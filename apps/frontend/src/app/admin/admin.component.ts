import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { Subscription } from 'rxjs';
import { NotificationService } from '../notification/notification.service';
import { StatusService } from '../status/status.service';
import { APP_VERSION } from '../version';
import { firmwareLabel, wifiLabel } from '../status/tree-info';
import { EventsLogComponent } from './events-log.component';
import { RemoteQrComponent } from './remote-qr.component';
import { ThemeChoice, ThemeService } from '../theme/theme.service';

// the date of the last backup downloaded from this browser
const LAST_BACKUP_KEY = 'xmas-leds.lastBackup';

@Component({
  selector: 'xmas-leds-admin',
  imports: [EventsLogComponent, RemoteQrComponent],
  templateUrl: './admin.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./admin.component.scss'],
})
export class AdminComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private notificationService = inject(NotificationService);
  private statusService = inject(StatusService);
  readonly theme = inject(ThemeService);
  readonly themes: { value: ThemeChoice; label: string }[] = [
    { value: 'dark', label: 'Sombre' },
    { value: 'light', label: 'Clair' },
    { value: 'auto', label: 'Auto' },
  ];

  readonly version = APP_VERSION;

  uploading = false;
  downloading = false;
  uploadingIndividual = false;
  showImport = false;
  showEvents = false;

  status: LedsStatus | undefined;
  received = false;
  treeAddress = '';
  ledCount = 0;
  lastBackup = localStorage.getItem(LAST_BACKUP_KEY) ?? '';

  private subscription?: Subscription;

  fileTypes = [
    { value: 'led-positions', label: 'Positions des LED', hint: 'xmas-tree-leds.csv', accept: '.csv' },
    { value: 'program', label: 'Programme', hint: 'program.csv', accept: '.csv' },
    { value: 'animation', label: 'Animation', hint: 'fichier .csv', accept: '.csv' },
    { value: 'image', label: "Image d'animation", hint: 'fichier .json', accept: '.json' },
    { value: 'tree-image', label: 'Photo de calibration', hint: 'fichier .jpg', accept: '.jpg,.jpeg,.png' },
  ];

  ngOnInit() {
    this.subscription = this.statusService.onStatus().subscribe((status) => {
      this.received = true;
      this.status = status;
    });
    this.http.get<{ treeAddress: string; ledCount: number }>('/api/admin/info').subscribe({
      next: (info) => {
        this.treeAddress = info.treeAddress;
        this.ledCount = info.ledCount;
      },
      error: () => undefined,
    });
  }

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  // ===== the tree =====

  get online(): boolean {
    return !!this.status?.defined;
  }

  get stateLabel(): string {
    if (!this.received) return 'Connexion…';
    if (!this.status) return 'Injoignable';
    return this.status.defined ? 'En ligne' : 'Non configuré';
  }

  get facts(): { k: string; v: string }[] {
    const s = this.status;
    const on = this.online;
    const facts = [
      { k: 'Adresse', v: (on && s?.ip) || this.treeAddress || '—' },
      { k: 'WiFi', v: (on && wifiLabel(s?.rssi)) || '—' },
      { k: 'Firmware', v: (on && firmwareLabel(s?.fw, s?.fwBuild)) || '—' },
      { k: 'Allumé depuis', v: on ? this.uptime(s?.up) : '—' },
      { k: 'LED', v: this.ledCount ? `${this.ledCount}` : '—' },
      { k: 'Mémoire libre', v: on && s?.heapFree ? `${Math.round(s.heapFree / 1024)} Ko` : '—' },
    ];
    return facts;
  }

  get space(): { used: string; total: string; percent: number } | undefined {
    const s = this.status;
    if (!this.online || !s?.totalBytes) return undefined;
    const mb = (b: number) => (b / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    return { used: mb(s.usedBytes ?? 0), total: mb(s.totalBytes), percent: (100 * (s.usedBytes ?? 0)) / s.totalBytes };
  }

  // restart of the board: only with a firmware that knows it (it gives its version)
  get canRestart(): boolean {
    return this.online && !!this.status?.fw && !this.restarting;
  }
  restarting = false;

  restart() {
    if (!confirm('Redémarrer le sapin ? Il s\'éteint quelques secondes puis reprend son programme.')) return;
    this.restarting = true;
    this.http.post('/api/admin/restart', {}).subscribe({
      next: () => {
        this.notificationService.launchNotif_OK('Le sapin redémarre…');
        // the button comes back once the tree had time to restart
        setTimeout(() => (this.restarting = false), 15000);
      },
      error: (error) => {
        this.notificationService.launchNotif_ERROR(`Impossible de redémarrer : ${error.error?.message || error.message}`);
        this.restarting = false;
      },
    });
  }

  // the page served by the tree itself (it works even when this server is off)
  get treePage(): string {
    return this.treeAddress ? `http://${this.treeAddress}/` : '';
  }

  private uptime(up?: number): string {
    if (up === undefined) return '—';
    const min = Math.floor(up / 60000);
    if (min < 1) return "à l'instant";
    const h = Math.floor(min / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d} j ${h % 24} h`;
    if (h > 0) return `${h} h ${String(min % 60).padStart(2, '0')} min`;
    return `${min} min`;
  }

  // ===== backups =====

  get lastBackupLabel(): string {
    if (!this.lastBackup) return 'aucune depuis ce navigateur';
    const d = new Date(this.lastBackup);
    const days = Math.floor((Date.now() - d.getTime()) / 86400000);
    if (days === 0) return `aujourd'hui à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    if (days === 1) return 'hier';
    return `il y a ${days} jours`;
  }

  downloadAllData() {
    this.downloading = true;
    this.http.get('/api/admin/export', { responseType: 'blob', observe: 'response' }).subscribe({
      next: (response) => {
        const blob = response.body;
        if (blob) {
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;

          // file name from the Content-Disposition header
          const contentDisposition = response.headers.get('Content-Disposition');
          let filename = 'xmas-leds-data.zip';
          const matches = contentDisposition ? /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition) : null;
          if (matches?.[1]) {
            filename = matches[1].replace(/['"]/g, '');
          }

          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);

          this.lastBackup = new Date().toISOString();
          localStorage.setItem(LAST_BACKUP_KEY, this.lastBackup);
          this.notificationService.launchNotif_OK('Sauvegarde téléchargée');
        }
        this.downloading = false;
      },
      error: (error) => {
        console.error('Error downloading data:', error);
        this.notificationService.launchNotif_ERROR('Impossible de télécharger la sauvegarde');
        this.downloading = false;
      },
    });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.name.endsWith('.zip')) {
      this.notificationService.launchNotif_ERROR('Choisis un fichier de sauvegarde (.zip)');
      return;
    }
    if (!confirm(`Restaurer « ${file.name} » ? Les positions, animations, images et le programme actuels seront remplacés.`)) {
      return;
    }
    this.uploadData(file);
  }

  uploadData(file: File) {
    this.uploading = true;
    const formData = new FormData();
    formData.append('file', file);

    this.http.post('/api/admin/import', formData).subscribe({
      next: () => {
        this.notificationService.launchNotif_OK('Sauvegarde restaurée');
        this.uploading = false;
      },
      error: (error) => {
        console.error('Error uploading data:', error);
        this.notificationService.launchNotif_ERROR(`Impossible de restaurer : ${error.error?.message || error.message}`);
        this.uploading = false;
      },
    });
  }

  // ===== advanced =====

  onIndividualFileSelected(event: Event, fileType: string) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // the same file can be chosen again
    input.value = '';
    if (file) this.uploadIndividualFile(file, fileType);
  }

  uploadIndividualFile(file: File, fileType: string) {
    this.uploadingIndividual = true;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', fileType);

    this.http.post<{ message?: string }>('/api/admin/upload-file', formData).subscribe({
      next: (response) => {
        this.notificationService.launchNotif_OK(response.message ?? 'Fichier importé');
        this.uploadingIndividual = false;
      },
      error: (error) => {
        console.error('Error uploading file:', error);
        this.notificationService.launchNotif_ERROR(`Impossible d'importer : ${error.error?.message || error.message}`);
        this.uploadingIndividual = false;
      },
    });
  }
}
