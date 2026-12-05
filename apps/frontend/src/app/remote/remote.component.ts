import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { RouterLink } from '@angular/router';
import { LedsEffect, LedsStatus, Point } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { LedsService } from '../leds/leds.service';
import { StatusService } from '../status/status.service';
import { RemoteService } from './remote.service';
import { AnimPreviewComponent } from './anim-preview.component';

interface EffectTile {
  name: LedsEffect;
  label: string;
  icon: string;
  usesColor: boolean;
}

/**
 * Remote control for everybody (#52): big buttons, usable on a phone by a child
 */
@Component({
  selector: 'xmas-leds-remote',
  templateUrl: './remote.component.html',
  styleUrl: './remote.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [MatIcon, MatSlider, MatSliderThumb, RouterLink, AnimPreviewComponent],
})
export class RemoteComponent implements OnInit, OnDestroy {
  private remoteService = inject(RemoteService);
  private ledsService = inject(LedsService);
  private statusService = inject(StatusService);

  readonly colors = ['FF0000', 'FF6000', 'FFC000', '00FF00', '00FFC0', '0080FF', '0000FF', '8000FF', 'FF0080', 'FFB060', 'FFFFFF'];

  readonly effects: EffectTile[] = [
    { name: 'solid', label: 'Couleur', icon: '🎨', usesColor: true },
    { name: 'breathing', label: 'Respiration', icon: '💓', usesColor: true },
    { name: 'twinkle', label: 'Étoiles', icon: '✨', usesColor: true },
    { name: 'rainbow', label: 'Arc-en-ciel', icon: '🌈', usesColor: false },
    { name: 'chase', label: 'Chenillard', icon: '🚂', usesColor: true },
  ];

  status: LedsStatus | undefined;
  animations: string[] = [];
  points: Point[] = [];
  busy = false;
  unreachable = false;
  // slider values (not overwritten by the status while the user moves them)
  brightness = 255;
  speed = 50;

  private subscription?: Subscription;

  ngOnInit(): void {
    this.subscription = this.statusService.onStatus().subscribe((status) => {
      // no status: the tree does not answer
      this.unreachable = !status;
      this.setStatus(status);
    });
    this.remoteService.getState().then((status) => this.setStatus(status));
    this.remoteService.getPoints().then((points) => (this.points = points));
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

  get currentEffect(): EffectTile | undefined {
    return this.status?.mode === 'effect' ? this.effects.find((e) => e.name === this.status?.effect) : undefined;
  }

  get color(): string {
    return this.status?.color ?? 'FF0000';
  }

  // the animation played by the program right now (automatic mode)
  get programAnim(): string {
    return this.isOn && this.status?.mode === 'program' ? (this.status?.anim ?? '') : '';
  }

  isAnimInProgram(name: string): boolean {
    return !!name && this.programAnim === name;
  }

  isAnimActive(name: string): boolean {
    return this.isOn && this.status?.mode === 'file' && this.status?.file === name;
  }

  isEffectActive(name: LedsEffect): boolean {
    return this.isOn && this.status?.mode === 'effect' && this.status?.effect === name;
  }

  isColorActive(color: string): boolean {
    return this.isOn && !!this.currentEffect?.usesColor && this.color === color;
  }

  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------
  togglePower() {
    this.run(() => this.remoteService.setPower(!this.isOn));
  }

  backToProgram() {
    this.run(() => this.remoteService.setMode('program'));
  }

  surprise() {
    this.run(() => this.remoteService.playRandom());
  }

  playAnim(name: string) {
    this.run(() => this.remoteService.playAnim(name));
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

  // ------------------------------------------------------------------
  // Display helpers
  // ------------------------------------------------------------------
  css(color: string): string {
    return '#' + color;
  }

  // the same pretty gradient for an animation every time
  animGradient(name: string): string {
    let hash = 0;
    for (const c of name) {
      hash = (hash * 31 + c.charCodeAt(0)) % 360;
    }
    return `linear-gradient(135deg, hsl(${hash}, 85%, 55%), hsl(${(hash + 70) % 360}, 85%, 45%))`;
  }

  // full name, only the "_" become spaces (Sparkle_0010 -> Sparkle 0010)
  label(name: string): string {
    return name.replace(/_+/g, ' ').trim() || name;
  }


  private setStatus(status: LedsStatus | undefined) {
    if (!status) {
      return;
    }
    this.status = status;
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
