import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDragPlaceholder, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { RouterLink } from '@angular/router';
import { ANIM_TYPES, DEFAULT_SEND_POWER, LedAnimation, LedProgram, LedsStatus, Point, ProgramSend } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { AnimationService } from '../animation/animation.service';
import { GENERATOR_LABELS } from '../animation/animation-editor/animation-editor.component';
import { PointsService } from '../points/points.service';
import { StatusService } from '../status/status.service';
import { TreeComponent } from '../tree/tree.component';
import { ScheduleComponent } from './schedule/schedule.component';

// color of each animation of the list (and of its part of the timeline)
const COLORS = ['#7FC8FF', '#F2B544', '#A779FF', '#FF6FA8', '#4AA8FF', '#3FB97F', '#FF9F5A', '#5FD4C4'];

interface Row {
  name: string;
  repeat: number;
  durationMs: number;
  color: string;
}

@Component({
  selector: 'xmas-leds-prog',
  templateUrl: './prog.component.html',
  styleUrl: './prog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CdkDropList, CdkDrag, CdkDragHandle, CdkDragPlaceholder, FormsModule, MatSlider, MatSliderThumb, RouterLink, ScheduleComponent, TreeComponent],
})
export class ProgComponent implements OnInit, OnDestroy {
  private pointsService = inject(PointsService);
  private animationService = inject(AnimationService);
  private statusService = inject(StatusService);

  points: Point[] = [];
  program = new LedProgram();
  lastSend?: ProgramSend;
  loaded = false;
  private anims = new Map<string, LedAnimation>();

  // power of the leds on the tree, in %
  power = DEFAULT_SEND_POWER;
  sending = false;
  adding = false;
  status?: LedsStatus;

  // preview of the whole program on the 3D tree
  previewing = '';
  previewRepeat = 0;
  private previewRun = 0;

  private subscriptions: Subscription[] = [];

  ngOnInit(): void {
    this.pointsService.getPointsFromBackend().then((points) => (this.points = points));
    this.subscriptions.push(
      this.animationService.animationsListNeedRefresh.subscribe(() => this.refreshData()),
      this.statusService.onStatus().subscribe((status) => (this.status = status)),
    );
    this.refreshData(true);
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((s) => s.unsubscribe());
    this.stopPreview();
  }

  async refreshData(first = false) {
    const [state, names] = await Promise.all([this.animationService.getProgramState(), this.animationService.getAnimationsList()]);
    const saved = names.filter((n) => !!n && !ANIM_TYPES.includes(n));

    // the program holds every saved animation (repeat 0: not played), in the order of the list
    const program = state.program;
    program.anims = program.anims.filter((a) => saved.includes(a));
    saved.filter((a) => !program.anims.includes(a)).forEach((a) => program.anims.push(a));
    program.anims.forEach((a) => (program.repeat[a] = program.repeat[a] > 0 ? program.repeat[a] : 0));
    this.program = program;
    this.lastSend = state.lastSend;
    if (first && this.lastSend?.power) {
      this.power = this.lastSend.power;
    }

    // animations removed
    for (const name of [...this.anims.keys()]) {
      if (!saved.includes(name)) this.anims.delete(name);
    }
    await Promise.all(
      saved
        .filter((n) => !this.anims.has(n))
        .map((n) =>
          this.animationService
            .getAnimationFromBackend(n)
            .then((anim) => this.anims.set(n, anim))
            .catch(() => undefined),
        ),
    );
    this.loaded = true;
  }

  // ===== the list =====

  get rows(): Row[] {
    return this.program.anims
      .filter((a) => this.program.repeat[a] > 0)
      .map((name, i) => ({ name, repeat: this.program.repeat[name], durationMs: this.duration(name), color: COLORS[i % COLORS.length] }));
  }

  // the saved animations that are not played
  get others(): string[] {
    return this.program.anims.filter((a) => !(this.program.repeat[a] > 0));
  }

  get totalMs(): number {
    return this.rows.reduce((t, r) => t + r.durationMs * r.repeat, 0);
  }

  duration(name: string): number {
    const anim = this.anims.get(name);
    if (!anim) return 0;
    if (anim.lines?.length) return anim.lines.reduce((t, l) => t + l.duration, 0);
    return anim.options?.find((o) => o.name.toLowerCase() === 'duration')?.valueN ?? 0;
  }

  meta(name: string): string {
    const anim = this.anims.get(name);
    const type = anim?.type ? (GENERATOR_LABELS[anim.type] ?? anim.type) : 'Importée';
    return anim ? `${type} · ${this.time(this.duration(name))}` : 'chargement…';
  }

  // the tree plays it right now
  isCurrent(name: string): boolean {
    const s = this.status;
    return !!s && s.on !== false && s.animOn !== false && (s.mode ?? 'program') === 'program' && s.anim === name;
  }

  drop(event: CdkDragDrop<Row[]>) {
    if (event.previousIndex === event.currentIndex) return;
    const played = this.rows.map((r) => r.name);
    moveItemInArray(played, event.previousIndex, event.currentIndex);
    this.program.anims = [...played, ...this.others];
    this.save();
  }

  // repeat 0: not played any more (back in the library)
  setRepeat(name: string, repeat: number) {
    const played = this.program.repeat[name] > 0;
    this.program.repeat[name] = Math.max(0, repeat);
    if (!played && repeat > 0) {
      // added: at the end of the list
      this.program.anims = [...this.rows.map((r) => r.name).filter((a) => a !== name), name, ...this.others];
    }
    this.save();
  }

  private save() {
    this.animationService.saveProgramToBackend(this.program, true).catch(() => this.refreshData());
  }

  // ===== what is not on the tree yet =====

  get changes(): string[] {
    const sent = this.lastSend;
    if (!sent) return [];
    const changes: string[] = [];
    const now = this.rows;
    const names = now.map((r) => r.name);
    names.filter((a) => !sent.anims.includes(a)).forEach((a) => changes.push(`${a} ajoutée`));
    sent.anims.filter((a) => !names.includes(a)).forEach((a) => changes.push(`${a} retirée`));
    now
      .filter((r) => sent.anims.includes(r.name) && sent.repeat[r.name] !== r.repeat)
      .forEach((r) => changes.push(`${r.name} : ×${sent.repeat[r.name]} → ×${r.repeat}`));
    const common = names.filter((a) => sent.anims.includes(a));
    if (common.join('\n') !== sent.anims.filter((a) => names.includes(a)).join('\n')) {
      changes.push('Ordre modifié');
    }
    (sent.modified ?? []).filter((a) => names.includes(a)).forEach((a) => changes.push(`${a} modifiée dans le Studio`));
    if (sent.power !== this.power) {
      changes.push(`Puissance ${sent.power} % → ${this.power} %`);
    }
    return changes;
  }

  get bannerText(): string {
    if (!this.lastSend) return 'Pas encore envoyé au sapin depuis ce serveur';
    const n = this.changes.length;
    if (n === 0) return this.lastSend.ok ? 'Le sapin a le dernier programme' : 'Le dernier envoi a échoué';
    return n > 1 ? `${n} changements pas encore sur le sapin` : '1 changement pas encore sur le sapin';
  }

  get upToDate(): boolean {
    return !!this.lastSend?.ok && this.changes.length === 0;
  }

  sendToTree() {
    this.sending = true;
    this.animationService
      .sendProgramToTree(this.program, this.power)
      .catch(() => undefined) // the notification shows the error
      .finally(() => {
        this.sending = false;
        this.refreshData();
      });
  }

  get sendDate(): string {
    if (!this.lastSend) return '';
    const d = new Date(this.lastSend.date);
    const today = new Date().toDateString() === d.toDateString();
    return today ? `aujourd'hui à ${this.clock(this.lastSend.date)}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${this.clock(this.lastSend.date)}`;
  }

  get space(): string {
    const s = this.lastSend;
    if (!s?.usedBytes) return '';
    const mb = (b: number) => (b / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    return s.totalBytes ? `${mb(s.usedBytes)} Mo utilisés sur ${mb(s.totalBytes)} Mo` : `${mb(s.usedBytes)} Mo utilisés`;
  }

  clock(iso: string): string {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  // ===== preview on the 3D tree =====

  async preview() {
    const run = ++this.previewRun;
    for (const row of this.rows) {
      const anim = this.anims.get(row.name);
      for (let r = 0; r < row.repeat && anim?.lines?.length; r++) {
        if (run !== this.previewRun) return;
        this.previewing = row.name;
        this.previewRepeat = r + 1;
        await this.animationService.visuByLine(anim.lines);
      }
    }
    if (run === this.previewRun) this.stopPreview();
  }

  stopPreview() {
    this.previewRun++;
    this.previewing = '';
    this.animationService.stopVisu();
  }

  // ===== formats =====

  // 42 s, 1 min 05 s
  time(ms: number): string {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s} s`;
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  }

  // 2:06
  short(ms: number): string {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
