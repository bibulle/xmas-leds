import { Component, OnInit, ChangeDetectionStrategy, inject, Input } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { filter } from 'rxjs';
import { LedsService } from '../leds/leds.service';
import { StatusService } from './status.service';
import { wifiLabel } from './tree-info';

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
  private router = inject(Router);

  @Input() compact = false;

  public ledStatus: LedsStatus | undefined;
  // no status received yet from the server
  private received = false;

  // the remote has its own big power button: no second one beside it
  onRemote = false;

  progress = 0;
  // current step of a transfer to the tree (#35)
  progressLabel = '';

  ngOnInit() {
    this.onRemote = this.isRemote(this.router.url);
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => (this.onRemote = this.isRemote(e.urlAfterRedirects)));
    this.statusService.onProgress().subscribe(({ value, label }) => {
      if (value < 100) {
        // a whole percent (the server sends fractions, e.g. 2 animations out of 7)
        this.progress = Math.max(1, Math.round(value));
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

  // WiFi signal (#97): "−61 dBm · bon", empty with an older firmware
  get wifi(): string {
    return wifiLabel(this.ledStatus?.rssi);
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

  // same meaning as the power button of the remote
  get isOn(): boolean {
    return this.ledStatus?.on ?? this.ledStatus?.animOn ?? false;
  }

  togglePower() {
    this.ledsService.toggleStartAnims(!this.isOn);
  }

  private isRemote(url: string): boolean {
    return url.split(/[?#]/)[0] === '/remote';
  }
}
