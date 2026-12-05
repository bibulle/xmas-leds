import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { EVENTS_MAX, EVENTS_MAX_AGE_MS, LedEvent, LedEventKind } from '@xmas-leds/api-interfaces';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';

/**
 * Journal of the tree (#100): what happened in the last 24 hours (at most EVENTS_MAX events),
 * kept in data/events.json so that a restart of the server does not lose it.
 */
@Injectable()
export class EventsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(EventsService.name);
  readonly file = 'data/events.json';
  private events: LedEvent[] = [];

  constructor() {
    try {
      if (existsSync(this.file)) {
        const saved = JSON.parse(readFileSync(this.file, 'utf-8'));
        if (Array.isArray(saved)) this.events = saved.filter((e) => e && typeof e.time === 'string' && typeof e.text === 'string');
      }
    } catch (e) {
      this.logger.warn(`Cannot read ${this.file}: ${e?.message ?? e}`);
    }
  }

  onApplicationBootstrap() {
    this.add('server', 'Serveur démarré');
  }

  add(kind: LedEventKind, text: string, ok?: boolean, now = new Date()) {
    this.events.push({ time: now.toISOString(), kind, text, ...(ok === undefined ? {} : { ok }) });
    this.prune(now);
    this.save();
  }

  // the most recent first
  list(now = new Date()): LedEvent[] {
    this.prune(now);
    return [...this.events].reverse();
  }

  // the last event of one of these kinds
  last(kinds: LedEventKind[]): LedEvent | undefined {
    for (let i = this.events.length - 1; i >= 0; i--) {
      if (kinds.includes(this.events[i].kind)) return this.events[i];
    }
    return undefined;
  }

  private prune(now: Date) {
    const oldest = now.getTime() - EVENTS_MAX_AGE_MS;
    this.events = this.events.filter((e) => Date.parse(e.time) >= oldest).slice(-EVENTS_MAX);
  }

  private save() {
    try {
      mkdirSync('data', { recursive: true });
      writeFileSync(this.file, JSON.stringify(this.events, null, 1));
    } catch (e) {
      this.logger.warn(`Cannot write ${this.file}: ${e?.message ?? e}`);
    }
  }
}
