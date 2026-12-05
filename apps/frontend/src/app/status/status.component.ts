import { Component, OnInit, ChangeDetectionStrategy, inject, Input } from '@angular/core';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { LedsService } from '../leds/leds.service';
import { StatusService } from './status.service';

export type TreeState = 'waiting' | 'online' | 'undefined' | 'offline';

// State of the tree: the card at the bottom of the sidebar, or a dot in the
// mobile top bar (#87)
@Component({
  selector: 'xmas-leds-status',
  templateUrl: './status.component.html',
  styleUrls: ['./status.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class StatusComponent implements OnInit {
  private ledsService = inject(LedsService);
  private statusService = inject(StatusService);

  @Input() compact = false;

  public ledStatus: LedsStatus | undefined;
  // no status received yet from the server
  private received = false;

  progress = 0;
  // current step of a transfer to the tree (#35)
  progressLabel = '';

  ngOnInit() {
    this.statusService.onProgress().subscribe(({ value, label }) => {
      if (value < 100) {
        this.progress = value;
        this.progressLabel = label;
      } else {
        this.progress = 0;
        this.progressLabel = '';
      }
    });
    this.statusService.onStatus().subscribe((status: LedsStatus) => {
      this.received = true;
      this.ledStatus = status;
    });
  }

  get state(): TreeState {
    if (!this.received) return 'waiting';
    if (!this.ledStatus) return 'offline';
    return this.ledStatus.defined ? 'online' : 'undefined';
  }

  get stateLabel(): string {
    switch (this.state) {
      case 'online':
        return 'Sapin en ligne';
      case 'undefined':
        return 'Aucun sapin configuré';
      case 'waiting':
        return 'Connexion au sapin…';
      default:
        return 'Sapin injoignable';
    }
  }

  get chipLabel(): string {
    switch (this.state) {
      case 'online':
        return 'En ligne';
      case 'undefined':
        return 'Non configuré';
      case 'waiting':
        return 'Connexion…';
      default:
        return 'Hors ligne';
    }
  }

  get uptime(): string {
    const up = this.ledStatus?.up;
    if (up === undefined) return '';
    const min = Math.floor(up / 60000);
    if (min < 1) return "à l'instant";
    const h = Math.floor(min / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d} j ${h % 24} h`;
    if (h > 0) return `${h} h ${String(min % 60).padStart(2, '0')}`;
    return `${min} min`;
  }

  get playing(): string {
    const s = this.ledStatus;
    if (!s || s.on === false) return s?.on === false ? 'Éteint' : '';
    if (s.mode === 'effect') return 'Ambiance';
    const anim = s.mode === 'file' ? s.file || s.anim : s.anim;
    return anim ? anim.replace(/\.csv$/, '').replace(/_/g, ' ') : '';
  }

  get usedPercent(): number {
    const s = this.ledStatus;
    if (!s?.totalBytes || s.usedBytes === undefined) return 0;
    return Math.min(100, Math.round((100 * s.usedBytes) / s.totalBytes));
  }

  get storage(): string {
    const s = this.ledStatus;
    if (!s?.totalBytes || s.usedBytes === undefined) return '';
    return `${this.mo(s.usedBytes)} / ${this.mo(s.totalBytes)} Mo`;
  }

  private mo(b: number): string {
    return (b / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  }

  toggleAnims() {
    this.ledsService.toggleStartAnims(!this.ledStatus?.animOn);
  }
}
