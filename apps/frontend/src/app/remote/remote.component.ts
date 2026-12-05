import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { LedAnimPreview, LedProgram, LedsEffect, LedsStatus, Point } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { LedsService } from '../leds/leds.service';
import { StatusService } from '../status/status.service';
import { RemoteService } from './remote.service';
import { AnimPreviewComponent } from './anim-preview.component';

interface EffectTile {
  name: LedsEffect;
  label: string;
  usesColor: boolean;
}

export type RemoteMode = 'program' | 'file' | 'effect';
type LibraryFilter = 'all' | 'fav' | 'program';

const FAVORITES_KEY = 'xmas-leds.favorites';
function readFavorites(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((n) => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Remote control (#52, redesigned in #87): what plays right now, and everything to change it
 */
@Component({
  selector: 'xmas-leds-remote',
  templateUrl: './remote.component.html',
  styleUrl: './remote.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [MatSlider, MatSliderThumb, AnimPreviewComponent],
})
export class RemoteComponent implements OnInit, OnDestroy {
  private remoteService = inject(RemoteService);
  private ledsService = inject(LedsService);
  private statusService = inject(StatusService);

  readonly colors: { hex: string; name: string }[] = [
    { hex: 'FF0000', name: 'rouge' },
    { hex: 'FF6000', name: 'orange' },
    { hex: 'FFC000', name: 'or' },
    { hex: '00FF00', name: 'vert' },
    { hex: '00FFC0', name: 'turquoise' },
    { hex: '0080FF', name: 'bleu ciel' },
    { hex: '0000FF', name: 'bleu' },
    { hex: '8000FF', name: 'violet' },
    { hex: 'FF0080', name: 'rose' },
    { hex: 'FFB060', name: 'blanc chaud' },
    { hex: 'FFFFFF', name: 'blanc' },
  ];

  readonly effects: EffectTile[] = [
    { name: 'solid', label: 'Couleur fixe', usesColor: true },
    { name: 'breathing', label: 'Respiration', usesColor: true },
    { name: 'twinkle', label: 'Étoiles', usesColor: true },
    { name: 'rainbow', label: 'Arc-en-ciel', usesColor: false },
    { name: 'chase', label: 'Chenillard', usesColor: true },
  ];

  readonly modes: { mode: RemoteMode; label: string }[] = [
    { mode: 'program', label: 'Automatique' },
    { mode: 'file', label: 'Une animation' },
    { mode: 'effect', label: 'Ambiance' },
  ];

  status: LedsStatus | undefined;
  animations: string[] = [];
  program: LedProgram | undefined;
  points: Point[] = [];
  durations: Record<string, number> = {};
  busy = false;
  unreachable = false;
  search = '';
  readonly filters: { filter: LibraryFilter; label: string }[] = [
    { filter: 'all', label: 'Toutes' },
    { filter: 'fav', label: 'Favorites' },
    { filter: 'program', label: 'Dans le programme' },
  ];
  filter: LibraryFilter = 'all';
  // favorite animations of this browser
  private favorites = new Set<string>(readFavorites());
  // slider values (not overwritten by the status while the user moves them)
  brightness = 255;
  speed = 50;
  // last animation played alone, to come back to it with « Une animation »
  private lastFile = '';

  private subscription?: Subscription;

  ngOnInit(): void {
    this.subscription = this.statusService.onStatus().subscribe((status) => {
      // no status: the tree does not answer
      this.unreachable = !status;
      this.setStatus(status);
    });
    this.remoteService.getState().then((status) => this.setStatus(status));
    this.remoteService.getPoints().then((points) => (this.points = points));
    this.remoteService.getProgram().then((program) => (this.program = program));
    this.loadAnimations();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  get treeDefined(): boolean {
    return !!this.status?.defined;
  }

  // a firmware without the live mode (#53) does not send the mode
  get liveAvailable(): boolean {
    return !!this.status?.mode;
  }

  get isOn(): boolean {
    return this.status?.on ?? this.status?.animOn ?? false;
  }

  get mode(): RemoteMode | undefined {
    return this.isOn ? this.status?.mode : undefined;
  }

  get modeLabel(): string {
    return this.modes.find((m) => m.mode === this.mode)?.label ?? '';
  }

  get currentEffect(): EffectTile | undefined {
    return this.mode === 'effect' ? this.effects.find((e) => e.name === this.status?.effect) : undefined;
  }

  get color(): string {
    return this.status?.color ?? 'FF0000';
  }

  // the animation on the tree right now (program or loop)
  get liveAnim(): string {
    if (this.mode === 'program') return this.status?.anim ?? '';
    if (this.mode === 'file') return this.status?.file ?? this.status?.anim ?? '';
    return '';
  }

  get liveTitle(): string {
    if (!this.isOn) return 'Sapin éteint';
    if (this.mode === 'effect') return this.currentEffect?.label ?? 'Ambiance';
    return this.liveAnim ? this.label(this.liveAnim) : this.mode === 'program' ? 'Programme' : '';
  }

  get liveSubtitle(): string {
    if (!this.isOn) return 'Allumez-le pour reprendre là où il en était.';
    const paused = this.paused ? 'En pause · ' : '';
    if (this.mode === 'program') {
      const next = this.nextInProgram;
      const pass = this.passLabel;
      const parts = [pass || 'Suit le programme', ...(next ? [`ensuite : ${this.label(next)}`] : [])];
      return paused + parts.join(' · ');
    }
    if (this.mode === 'file') return paused + 'Joue en boucle';
    if (this.mode === 'effect' && this.paused) return 'En pause';
    if (this.mode === 'effect') return this.currentEffect?.usesColor ? 'Calculée par le sapin, dans la couleur choisie' : 'Calculée par le sapin';
    return '';
  }

  // ===== pause and progress (#96), with a firmware that knows them =====

  get canPause(): boolean {
    return this.isOn && this.status?.paused !== undefined;
  }

  get paused(): boolean {
    return this.isOn && this.status?.paused === true;
  }

  // "2e passage sur 3" (only when the animation is played more than once)
  get passLabel(): string {
    const pass = this.status?.pass ?? 0;
    const passes = this.status?.passes ?? 0;
    if (this.mode !== 'program' || passes < 2 || pass < 1) return '';
    return `${pass === 1 ? '1er' : pass + 'e'} passage sur ${passes}`;
  }

  // progress in the current animation, undefined when unknown (effect, older firmware)
  get liveProgress(): number | undefined {
    if (!this.isOn || this.mode === 'effect') return undefined;
    return this.status?.progress;
  }

  togglePause() {
    this.run(() => this.remoteService.setPaused(!this.paused));
  }

  // the animation after the current one in the program (first occurrence)
  get nextInProgram(): string {
    const anims = this.program?.anims ?? [];
    const i = anims.indexOf(this.liveAnim);
    return i >= 0 && anims.length > 1 ? anims[(i + 1) % anims.length] : '';
  }

  get brightnessPercent(): number {
    return Math.round((this.brightness * 100) / 255);
  }

  // library after the filter and the search, favorites first
  get shownAnimations(): string[] {
    const words = this.normalize(this.search).split(/\s+/).filter(Boolean);
    const inProgram = new Set(this.program?.anims ?? []);
    const shown = this.animations.filter((a) => {
      if (this.filter === 'fav' && !this.favorites.has(a)) return false;
      if (this.filter === 'program' && !inProgram.has(a)) return false;
      const name = this.normalize(this.label(a));
      return words.every((w) => name.includes(w));
    });
    return shown.sort((a, b) => Number(this.favorites.has(b)) - Number(this.favorites.has(a)));
  }

  isFavorite(name: string): boolean {
    return this.favorites.has(name);
  }

  toggleFavorite(name: string) {
    if (this.favorites.has(name)) this.favorites.delete(name);
    else this.favorites.add(name);
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...this.favorites]));
  }

  setFilter(filter: LibraryFilter) {
    this.filter = filter;
  }

  isAnimLive(name: string): boolean {
    return !!name && this.liveAnim === name;
  }

  isEffectActive(name: LedsEffect): boolean {
    return this.mode === 'effect' && this.status?.effect === name;
  }

  isColorActive(color: string): boolean {
    return !!this.currentEffect?.usesColor && this.color === color;
  }

  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------
  togglePower() {
    this.run(() => this.remoteService.setPower(!this.isOn));
  }

  setMode(mode: RemoteMode) {
    if (mode === 'file') {
      const name = this.lastFile || this.liveAnim || this.animations[0];
      if (name) this.playAnim(name);
      return;
    }
    this.run(() => this.remoteService.setMode(mode));
  }

  surprise() {
    this.run(() => this.remoteService.playRandom());
  }

  playAnim(name: string) {
    this.run(() => this.remoteService.playAnim(name));
  }

  // in the program: previous / next line of the program (firmware #96);
  // otherwise previous / next animation of the library (as shown, with the search), played in loop
  step(delta: number) {
    if (this.mode === 'program' && this.status?.pass !== undefined) {
      this.run(() => this.remoteService.stepProgram(delta > 0 ? 1 : -1));
      return;
    }
    const list = this.shownAnimations.length ? this.shownAnimations : this.animations;
    if (list.length === 0) return;
    const i = list.indexOf(this.liveAnim);
    const next = i < 0 ? (delta > 0 ? 0 : list.length - 1) : (i + delta + list.length) % list.length;
    this.playAnim(list[next]);
  }

  playEffect(effect: EffectTile) {
    this.run(() => this.remoteService.setEffect({ name: effect.name, speed: this.speed }));
  }

  // a color is applied to the current effect if it uses one, otherwise the whole tree takes this color
  chooseColor(color: string) {
    color = color.replace('#', '').toUpperCase();
    const effect = this.currentEffect?.usesColor ? this.currentEffect.name : 'solid';
    this.run(() => this.remoteService.setEffect({ name: effect, color }));
  }

  changeBrightness(value: number) {
    this.brightness = value;
    this.run(() => this.remoteService.setBrightness(value));
  }

  changeSpeed(value: number) {
    this.speed = value;
    this.run(() => this.remoteService.setEffect({ speed: value }));
  }

  setSearch(value: string) {
    this.search = value;
  }

  onPreview(name: string, preview: LedAnimPreview) {
    if (preview.durationMs) this.durations[name] = preview.durationMs;
  }

  // ------------------------------------------------------------------
  // Display helpers
  // ------------------------------------------------------------------
  css(color: string): string {
    return '#' + color;
  }

  // full name, only the "_" become spaces (Sparkle_0010 -> Sparkle 0010)
  label(name: string): string {
    return name.replace(/_+/g, ' ').trim() || name;
  }

  duration(name: string): string {
    const ms = this.durations[name];
    if (!ms) return '';
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s} s`;
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
  }

  private normalize(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
  }

  private setStatus(status: LedsStatus | undefined) {
    if (!status) {
      return;
    }
    this.status = status;
    if (status.mode === 'file' && status.file) this.lastFile = status.file;
    if (status.brightness !== undefined) this.brightness = status.brightness;
    if (status.speed !== undefined) this.speed = status.speed;
  }

  private loadAnimations() {
    this.ledsService
      .getAnimationsList()
      .then((list) => {
        this.animations = Array.isArray(list) ? [...list].sort((a, b) => a.localeCompare(b)) : [];
      })
      .catch(() => (this.animations = []));
  }

  private async run(action: () => Promise<LedsStatus | undefined>) {
    this.busy = true;
    try {
      this.setStatus(await action());
    } finally {
      this.busy = false;
    }
  }
}
