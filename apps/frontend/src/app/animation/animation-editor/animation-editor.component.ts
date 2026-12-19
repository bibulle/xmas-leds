import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { ANIM_NAME_MAX, Color, ImageAnimation, Led, LedAnimOption, LedAnimOptionType, LedAnimation, Line, Point, cleanAnimName } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { AnimationService } from '../animation.service';
import { LedAnimationVertical } from '../led-animation-vertical';
import { LedAnimationSparkle } from '../led-animation-sparkle';
import { LedAnimationImage } from '../led-animation-image';
import { LedAnimationSnow } from '../led-animation-snow';
import { LedAnimationFire } from '../led-animation-fire';
import { PixelCanvasComponent } from '../pixel-canvas/pixel-canvas.component';
import { TreeComponent, TreeView } from '../../tree/tree.component';

interface LibraryGroup {
  name: string;
  items: LedAnimation[];
}

// readable names of the generators and of their options (the option names are stored in the files: not renamed)
export const GENERATOR_LABELS: Record<string, string> = { Vertical: 'Vertical', Sparkle: 'Étincelles', Image: 'Image', Snow: 'Neige', Fire: 'Feu de cheminée' };
const GENERATOR_HINTS: Record<string, string> = {
  Vertical: 'Des traînées qui montent en tournant autour du sapin',
  Sparkle: 'Des étincelles sur un fond de couleurs',
  Image: 'Une image animée projetée sur le sapin',
  Snow: 'Des flocons qui tombent à travers le sapin, en 3D',
  Fire: 'Un feu de cheminée qui monte du pied du sapin',
};
const OPTION_LABELS: Record<string, string> = {
  Duration: 'Durée',
  'Nb step': 'Nombre de pas',
  'Nb sparkle': "Nombre d'étincelles",
  'Tail size': 'Longueur de la traîne',
  'Nb step vert': 'Pas verticaux',
  'Nb step rota': 'Pas de rotation',
  'Rotation tot': 'Rotation totale',
  'Angle X': 'Inclinaison X',
  'Angle Y': 'Inclinaison Y',
  'Angle Z': 'Inclinaison Z',
  'Color Sparkle': 'Étincelle',
  'Color 1': 'Fond 1',
  'Color 2': 'Fond 2',
  'Color 3': 'Fond 3',
  'Color 4': 'Fond 4',
  'Color 5': 'Fond 5',
  'Color 1 bas': 'Bas 1',
  'Color 2 bas': 'Bas 2',
  'Color 1 haut': 'Haut 1',
  'Color 2 haut': 'Haut 2',
  'Nb flakes': 'Nombre de flocons',
  'Flake size': 'Taille des flocons',
  Wind: 'Vent',
  'Snow ground': 'Neige au sol',
  'Color Snow': 'Neige',
  'Color Sky': 'Ciel',
  'Flame height': 'Hauteur des flammes',
  Turbulence: 'Turbulence',
  Speed: 'Vitesse',
  'Nb sparks': "Nombre d'escarbilles",
  'Color Ember': 'Braises',
  'Color Flame': 'Flammes',
  'Color Core': 'Cœur du feu',
};

/**
 * Studio (#87): library of the saved animations, 3D preview with a player, settings of the animation
 */
// the strip of steps of the player: at most this number of marks
const STRIP_MAX_TICKS = 120;
interface StripTick {
  color: string; // '' when every led is off
  opacity: number;
}

@Component({
  selector: 'xmas-leds-animation-editor',
  templateUrl: './animation-editor.component.html',
  styleUrls: ['./animation-editor.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, MatMenu, MatMenuItem, MatMenuTrigger, MatSlider, MatSliderThumb, PixelCanvasComponent, TreeComponent],
})
export class AnimationEditorComponent implements OnInit, OnDestroy {
  private animationService = inject(AnimationService);

  @Input() public points: Point[] = [];

  readonly OptionType = LedAnimOptionType;
  readonly nameMax = ANIM_NAME_MAX;
  readonly views: { view: TreeView; label: string }[] = [
    { view: '3d', label: '3D' },
    { view: 'front', label: 'Face' },
    { view: 'top', label: 'Dessus' },
  ];

  imageAnimations: ImageAnimation[] = [];

  // the generators (new animation), then the saved animations
  public animations: LedAnimation[] = [
    new LedAnimationVertical('Vertical', this.animationService),
    new LedAnimationSparkle('Sparkle', this.animationService),
    new LedAnimationImage('Image', this.animationService),
    new LedAnimationSnow('Snow', this.animationService),
    new LedAnimationFire('Fire', this.animationService),
  ];
  selectedAnim: LedAnimation | undefined;

  search = '';
  view: TreeView = '3d';
  alsoOnTree = false;
  calculating = false;

  // player
  playing = false;
  step = 0;
  steps = 0;
  elapsedMs = 0;
  totalMs = 0;

  // name of the animation: chosen when saving, or to rename a saved animation
  animName = '';
  // animation to select once the list is refreshed (after a save or a rename)
  private pendingSelect?: string;
  private subscriptions: Subscription[] = [];

  ngOnInit() {
    this.animationService.loadImageAnimations().then((value) => {
      if (value) {
        this.imageAnimations = value;
        this.selectedAnim?.options
          .filter((o) => o.type === LedAnimOptionType.IMAGE)
          .forEach((o) => {
            if (!o.valueI && this.imageAnimations.length > 0) {
              o.valueI = this.imageAnimations[0];
            }
          });
      }
    });
    this.subscriptions.push(
      this.animationService.animationsListNeedRefresh.subscribe(() => this.refreshData()),
      this.animationService.visuProgress.subscribe((p) => {
        this.playing = p.playing;
        this.step = p.index;
        this.steps = p.total;
        this.elapsedMs = p.elapsedMs;
        this.totalMs = p.totalMs;
      })
    );
    this.refreshData();
  }

  ngOnDestroy() {
    this.subscriptions.forEach((s) => s.unsubscribe());
    this.animationService.stopVisu();
  }

  // ------------------------------------------------------------------
  // Library
  // ------------------------------------------------------------------
  get generators(): LedAnimation[] {
    return this.animations.filter((a) => !a.existOnBackend);
  }

  // saved animations, grouped by generator (an imported file has none)
  get groups(): LibraryGroup[] {
    const words = this.normalize(this.search).split(/\s+/).filter(Boolean);
    const saved = this.animations.filter((a) => a.existOnBackend && words.every((w) => this.normalize(this.label(a.titre)).includes(w)));
    const groups: LibraryGroup[] = [];
    for (const type of [...Object.keys(GENERATOR_LABELS), '']) {
      const items = saved.filter((a) => (a.type ?? '') === type || (type === '' && !(a.type && GENERATOR_LABELS[a.type])));
      if (items.length) groups.push({ name: type ? GENERATOR_LABELS[type] : 'Importées', items });
    }
    return groups;
  }

  get savedCount(): number {
    return this.animations.filter((a) => a.existOnBackend).length;
  }

  generatorLabel(type?: string): string {
    return type ? (GENERATOR_LABELS[type] ?? type) : 'Importée';
  }

  generatorHint(type?: string): string {
    return type ? (GENERATOR_HINTS[type] ?? '') : '';
  }

  newAnimation(generator: LedAnimation) {
    this.selectAnim(generator);
  }

  selectAnim(anim: LedAnimation | undefined) {
    this.selectedAnim = anim;
    // a generator: empty name (automatic name), a saved animation: its name
    this.animName = anim?.existOnBackend ? anim.titre : '';
    if (!anim) {
      this.animationService.stopVisu();
      return;
    }
    anim.options
      .filter((o) => o.type === LedAnimOptionType.IMAGE)
      .forEach((o) => {
        if (!o.valueI && this.imageAnimations.length > 0) {
          o.valueI = this.imageAnimations[0];
        }
        // the colors of the image (the saved ones are in valueS of the image option)
        if (o.valueI && anim instanceof LedAnimationImage) {
          anim.updateColorOptionsForImage(o.valueI, o.valueS);
        }
      });
    // a saved animation is shown right away
    if (anim.lines.length > 0) {
      this.play();
    } else {
      this.animationService.stopVisu();
    }
  }

  refreshData() {
    this.animationService.getAnimationsList().then((anims) => {
      // remove not existing
      this.animations = this.animations.filter((anim) => !anim.existOnBackend || anims.find((a) => a === anim.titre));

      // add new one
      anims.forEach((name) => {
        const anim = this.animations.find((a) => a.titre === name);
        if (!anim) {
          this.animationService.getAnimationFromBackend(name).then((anim) => {
            anim.existOnBackend = true;
            this.animations.push(anim);
            this.animationService.sortAnimations(this.animations);
            if (anim.titre === this.pendingSelect) {
              this.pendingSelect = undefined;
              this.selectAnim(anim);
            }
          });
        } else if (anim.titre === this.pendingSelect) {
          this.pendingSelect = undefined;
          this.selectAnim(anim);
        }
      });
      if (this.selectedAnim && !this.animations.includes(this.selectedAnim)) {
        this.selectAnim(undefined);
      }
    });
  }

  // ------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------
  get numberOptions(): LedAnimOption[] {
    return this.selectedAnim?.options.filter((o) => o.type === LedAnimOptionType.NUMBER) ?? [];
  }

  get imageOption(): LedAnimOption | undefined {
    return this.selectedAnim?.options.find((o) => o.type === LedAnimOptionType.IMAGE);
  }

  // the colors of the generator, and those of the chosen image
  get colorOptions(): LedAnimOption[] {
    const own = this.selectedAnim?.options.filter((o) => o.type === LedAnimOptionType.COLOR) ?? [];
    const image = this.selectedAnim instanceof LedAnimationImage ? this.selectedAnim.imageColorOptions : [];
    return [...own, ...image];
  }

  get editable(): boolean {
    return !!this.selectedAnim?.calculateInternal;
  }

  // the settings changed since the last calculation: to calculate again before saving
  get changed(): boolean {
    return !!this.selectedAnim?.optionsChanged?.();
  }

  get canSave(): boolean {
    return !!this.selectedAnim && this.selectedAnim.lines.length > 0 && !this.changed;
  }

  optionLabel(option: LedAnimOption): string {
    return OPTION_LABELS[option.name] ?? option.name;
  }

  optionValue(option: LedAnimOption): string {
    const v = option.valueN ?? 0;
    if (option.unit === 'ms') {
      return v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : `${v} ms`;
    }
    return `${v.toLocaleString('fr-FR')}${option.unit ? ' ' + option.unit : ''}`;
  }

  optionStep(option: LedAnimOption): number {
    const range = (option.max ?? 100) - (option.min ?? 0);
    return range >= 5000 ? 100 : range >= 1000 ? 10 : 1;
  }

  setNumber(option: LedAnimOption, value: number) {
    option.valueN = value;
  }

  hex(option: LedAnimOption): string {
    const c = Color.fromString(option.valueS || '#000000');
    return '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  setColor(option: LedAnimOption, hex: string) {
    option.valueS = Color.toString(Color.fromString(hex));
  }

  onImageClick(image: ImageAnimation) {
    const option = this.imageOption;
    if (!option) return;
    option.valueI = image;
    if (this.selectedAnim instanceof LedAnimationImage) {
      this.selectedAnim.updateColorOptionsForImage(image);
    }
  }

  // ------------------------------------------------------------------
  // Name
  // ------------------------------------------------------------------
  get cleanedName(): string {
    return cleanAnimName(this.animName);
  }

  // the line under the name field
  get nameHint(): string {
    if (!this.cleanedName) {
      return this.selectedAnim?.type ? `Nom automatique : ${this.selectedAnim.type}_0001…` : '';
    }
    if (this.cleanedName !== this.animName.trim()) {
      return `Sera enregistrée sous ${this.cleanedName}`;
    }
    if (this.selectedAnim?.existOnBackend && this.cleanedName === this.selectedAnim.titre) {
      return 'Enregistrée';
    }
    return '';
  }

  get canRename(): boolean {
    return !!this.selectedAnim?.existOnBackend && !!this.cleanedName && this.cleanedName !== this.selectedAnim.titre;
  }

  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------
  async calculate() {
    const anim = this.selectedAnim;
    if (!anim?.calculate || !anim.calculateInternal || this.calculating) {
      return;
    }
    this.calculating = true;
    try {
      // the generator shows the result on the 3D tree at the end
      await anim.calculate(this.points);
      if (this.alsoOnTree) this.animationService.mimicToTree(anim.lines);
    } finally {
      this.calculating = false;
    }
  }

  togglePlay() {
    if (this.playing) {
      this.animationService.stopVisu();
    } else {
      this.play();
    }
  }

  play() {
    const lines = this.selectedAnim?.lines ?? [];
    if (lines.length === 0) return;
    this.animationService.visuByLine(lines);
    if (this.alsoOnTree) this.animationService.mimicToTree(lines);
  }

  playOnTree() {
    const lines = this.selectedAnim?.lines ?? [];
    if (lines.length === 0) return;
    this.animationService.visuByLine(lines);
    this.animationService.mimicToTree(lines);
  }

  async save() {
    if (!this.selectedAnim || !this.canSave) {
      return;
    }
    // the saved animation is selected (it can be renamed or edited right away)
    const name = await this.animationService.saveFileToBackend(this.selectedAnim, this.animName).catch(() => undefined);
    if (name) {
      this.pendingSelect = name;
    }
  }

  async rename() {
    if (!this.selectedAnim || !this.canRename) {
      return;
    }
    const name = await this.animationService.renameAnimation(this.selectedAnim.titre, this.animName).catch(() => undefined);
    if (name) {
      this.pendingSelect = name;
    }
  }

  remove() {
    const anim = this.selectedAnim;
    if (!anim?.existOnBackend) return;
    if (!confirm(`Supprimer l'animation « ${this.label(anim.titre)} » du serveur ?\nElle restera sur le sapin jusqu'au prochain envoi du programme.`)) return;
    this.animationService.deleteFileFromBackend(anim).catch(() => undefined);
  }

  setView(view: TreeView) {
    this.view = view;
  }

  // ------------------------------------------------------------------
  // Display helpers
  // ------------------------------------------------------------------
  label(name: string): string {
    return name.replace(/_+/g, ' ').trim() || name;
  }

  duration(a: LedAnimation): number {
    return a.lines.reduce((t, l) => t + l.duration, 0);
  }

  time(ms: number): string {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ===== the strip of steps under the preview =====

  get stepCount(): number {
    return this.selectedAnim?.lines?.length ?? 0;
  }

  // the step shown by the cursor
  get currentStep(): number {
    return Math.max(0, Math.min(this.step, this.stepCount - 1));
  }

  get headPos(): number {
    return this.stepCount ? (100 * Math.min(this.step, this.stepCount)) / this.stepCount : 0;
  }

  // one mark per step (or per group of steps on a long animation): the mean color of the lit leds
  get ticks(): StripTick[] {
    const lines = this.selectedAnim?.lines ?? [];
    if (lines !== this.ticksOf) {
      this.ticksOf = lines;
      this.ticksCache = this.computeTicks(lines);
    }
    return this.ticksCache;
  }
  private ticksOf?: Line[];
  private ticksCache: StripTick[] = [];

  private computeTicks(lines: Line[]): StripTick[] {
    if (lines.length === 0) return [];
    const count = Math.min(lines.length, STRIP_MAX_TICKS);
    const state = new Map<number, Led>();
    const ledCount = Math.max(1, this.points.length);
    const ticks: StripTick[] = [];
    let next = 0;
    for (let t = 0; t < count; t++) {
      // the colors at the end of the steps of this mark
      const end = Math.round(((t + 1) * lines.length) / count);
      for (; next < end; next++) lines[next].leds.forEach((l) => state.set(l.index, l));
      // the most frequent color (roughly) of the lit leds: a mean of a rainbow would be white
      const groups = new Map<number, { n: number; r: number; g: number; b: number }>();
      let lit = 0;
      state.forEach((l) => {
        if (l.r + l.g + l.b === 0) return;
        lit++;
        const max = Math.max(l.r, l.g, l.b);
        const key = (Math.round((3 * l.r) / max) << 4) | (Math.round((3 * l.g) / max) << 2) | Math.round((3 * l.b) / max);
        const grp = groups.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        grp.n++;
        grp.r += l.r;
        grp.g += l.g;
        grp.b += l.b;
        groups.set(key, grp);
      });
      if (lit === 0) {
        ticks.push({ color: '', opacity: 1 });
        continue;
      }
      let best = { n: 0, r: 0, g: 0, b: 0 };
      groups.forEach((grp) => (best = grp.n > best.n ? grp : best));
      // full brightness: the mark shows the color, its opacity how much of the tree is lit
      const max = Math.max(best.r, best.g, best.b) || 1;
      const c = (v: number) => Math.round((255 * v) / max);
      ticks.push({ color: `rgb(${c(best.r)}, ${c(best.g)}, ${c(best.b)})`, opacity: 0.45 + 0.55 * Math.min(1, (3 * lit) / ledCount) });
    }
    return ticks;
  }

  // jump to a step (and play from there)
  seek(index: number) {
    const lines = this.selectedAnim?.lines ?? [];
    if (lines.length === 0 || isNaN(index)) return;
    this.animationService.visuByLine(lines, 1, Math.max(0, Math.min(index, lines.length - 1)));
  }

  get progress(): number {
    return this.totalMs ? Math.min(100, (100 * this.elapsedMs) / this.totalMs) : 0;
  }

  private normalize(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
  }
}
