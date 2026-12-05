import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { ApiReturn, LedEvent, LedEventKind } from '@xmas-leds/api-interfaces';
import { lastValueFrom } from 'rxjs';

const ICONS: Record<LedEventKind, string> = {
  server: '▸',
  online: '●',
  offline: '●',
  restart: '↻',
  send: '↑',
  power: '⏻',
  mode: '◆',
  restore: '↺',
};

/**
 * Journal of the tree (#100): what happened in the last 24 hours, the most recent first
 */
@Component({
  selector: 'xmas-leds-events-log',
  templateUrl: './events-log.component.html',
  styleUrl: './events-log.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class EventsLogComponent implements OnInit {
  private http = inject(HttpClient);

  events: LedEvent[] = [];
  loading = true;
  failed = false;

  ngOnInit(): void {
    this.load();
  }

  async load() {
    this.loading = true;
    try {
      this.events = (await lastValueFrom(this.http.get<ApiReturn>('/api/admin/events'))).events ?? [];
      this.failed = false;
    } catch {
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }

  icon(event: LedEvent): string {
    return ICONS[event.kind] ?? '•';
  }

  // "14:32", "hier 22:10"
  when(event: LedEvent, now = new Date()): string {
    const date = new Date(event.time);
    const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return date.toDateString() === now.toDateString() ? time : `hier ${time}`;
  }
}
