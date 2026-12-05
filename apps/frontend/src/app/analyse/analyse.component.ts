import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Advancement, Config, Point, Status } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { ConfigService } from '../config.service';
import { AnalyseService, FoundLed } from './analyse.service';
import { CaptureComponent } from './capture/capture.component';
import { LedCheckComponent } from './led-check.component';
import { facesSeen } from './led-check';

type Step = 'camera' | 'capture' | 'check' | 'save';

const ANGLES = [0, 90, 180, 270];

@Component({
  selector: 'xmas-leds-analyse',
  templateUrl: './analyse.component.html',
  styleUrls: ['./analyse.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CaptureComponent, LedCheckComponent, RouterLink],
})
export class AnalyzeComponent implements OnInit, OnDestroy {
  private analyseService = inject(AnalyseService);
  private configService = inject(ConfigService);

  readonly Status = Status;
  readonly angles = ANGLES;

  config: Config = new Config();
  advancement: Advancement = new Advancement();
  found: (FoundLed | null)[][] = [[], [], [], []];
  // the last captured image (with the led found framed)
  imageUrl = '';
  points: Point[] = [];

  // the camera step is done (the user started the captures)
  started = false;
  // the positions were saved
  saved = false;
  showAdvanced = false;

  private subscriptions: Subscription[] = [];

  ngOnInit() {
    this.subscriptions.push(
      this.analyseService.imageObservable().subscribe((img) => (this.imageUrl = img.toDataURL())),
      this.analyseService.foundObservable().subscribe((found) => (this.found = found)),
      this.analyseService.avancementObservable().subscribe((a) => {
        if (this.advancement.status === Status.SAVING && a.status === Status.WAITING) {
          this.saved = true;
        }
        if (a.status === Status.WAIT_FOR_SAVE && this.advancement.status !== Status.WAIT_FOR_SAVE) {
          this.setPoints(this.analyseService.getPoints());
        }
        this.advancement = a;
      }),
      this.configService.getObservable().subscribe((c) => (this.config = c)),
    );
  }

  ngOnDestroy() {
    this.subscriptions.forEach((s) => s.unsubscribe());
  }

  // ===== the wizard =====

  get step(): Step {
    const s = this.advancement.status;
    if (this.saved || s === Status.SAVING) return 'save';
    if (s === Status.CALCULATING || s === Status.WAIT_FOR_SAVE) return 'check';
    if (s === Status.GETTING_LED || this.started) return 'capture';
    return 'camera';
  }

  get steps() {
    const order: Step[] = ['camera', 'capture', 'check', 'save'];
    const current = order.indexOf(this.step);
    const faces = this.facesDone;
    const subs = [
      this.config.loadCaptureFromDisk ? 'images enregistrées' : 'cadrer le sapin',
      this.step === 'capture' ? `face ${Math.min(faces + 1, 4)} sur 4` : faces === 4 ? '4 faces' : 'les 4 faces',
      'positions en 3D',
      this.saved ? 'enregistré' : 'positions des LED',
    ];
    return ['Caméra', 'Prises de vue', 'Vérification 3D', 'Enregistrer'].map((title, i) => ({
      title,
      sub: subs[i],
      state: i < current || (i === 3 && this.saved) ? 'done' : i === current ? 'cur' : 'todo',
    }));
  }

  // ===== faces =====

  get face(): number {
    return (this.advancement.angle ?? 0) / 90;
  }

  // a face is done when all its leds were captured
  faceDone(i: number): boolean {
    return this.found[i]?.length === this.config.ledCount && (i < this.face || this.step !== 'capture');
  }

  get facesDone(): number {
    return ANGLES.filter((_, i) => this.faceDone(i)).length;
  }

  foundCount(i: number): number {
    return (this.found[i] ?? []).filter((f) => !!f).length;
  }

  faceState(i: number): { label: string; kind: 'done' | 'cur' | 'todo' } {
    if (this.faceDone(i)) return { label: `${this.foundCount(i)} LED · terminé`, kind: 'done' };
    if (this.step === 'capture' && i === this.face) {
      return { label: this.capturing ? 'en cours' : 'à lancer', kind: 'cur' };
    }
    return { label: 'à faire', kind: 'todo' };
  }

  get capturing(): boolean {
    return this.advancement.status === Status.GETTING_LED;
  }

  // the leds found on the current face, for the dots on the image
  get dots(): FoundLed[] {
    return (this.found[this.face] ?? []).filter((f): f is FoundLed => !!f);
  }

  // the led being captured (1..ledCount)
  get ledIndex(): number {
    return this.capturing ? (this.advancement.led ?? 0) + 1 : (this.found[this.face]?.length ?? 0);
  }

  get resolution(): string {
    const { width, height } = this.analyseService.getImageSize();
    return width && height ? `${width}×${height}` : '';
  }

  // ===== 3D check =====

  // computed once (a new array at each refresh would put the 3D camera back in place)
  missing: number[] = [];
  placedPoints: Point[] = [];
  // on how many faces each led was seen (#101), unknown with the base file
  faces?: number[];

  private setPoints(points: Point[]) {
    this.points = points;
    this.faces = facesSeen(this.found, points.length);
    this.countPlaced();
  }

  // (the 3D check corrects the points in place)
  countPlaced() {
    const placed = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
    this.placedPoints = this.points.filter(placed);
    this.missing = this.points.map((p, i) => (placed(p) ? -1 : i)).filter((i) => i >= 0);
  }

  // ===== actions =====

  start() {
    this.started = true;
    this.saved = false;
  }

  // captures the current face (or loads the base file / saves, depending on the state)
  next() {
    this.analyseService.nextStepAnalyse();
  }

  stopFace() {
    this.analyseService.stopFace();
  }

  restart() {
    this.analyseService.resetAnalyse();
    this.started = false;
    this.saved = false;
    this.imageUrl = '';
    this.setPoints([]);
  }

  // ===== advanced settings =====

  toogleLoadCaptureFromDisk() {
    this.configService.toogleLoadCaptureFromDisk();
  }
  toogleWaitBetweenLeds() {
    this.configService.toogleWaitBetweenLeds();
  }
  toogleDontUseLed() {
    this.configService.toogleDontUseLed();
  }
  setLedCount(ev: Event) {
    this.configService.setLedCount(+(ev.target as HTMLInputElement).value);
  }
  toogleDontSaveCsvToBackend() {
    this.configService.toogleDontSaveCsvToBackend();
  }
  toogleUseBaseFile() {
    this.configService.toogleUseBaseFile();
  }
}
