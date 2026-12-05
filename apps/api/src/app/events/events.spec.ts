import { LedsStatus } from '@xmas-leds/api-interfaces';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { EventsService } from './events.service';
import { statusEvents } from './status-events';

const base: LedsStatus = { defined: true, up: 100, on: true, mode: 'program', anim: 'Neige', file: '', effect: 'rainbow' };

describe('statusEvents', () => {
  it('says nothing for the first status or when nothing changes', () => {
    expect(statusEvents(undefined, base)).toEqual([]);
    expect(statusEvents(base, { ...base, up: 105, anim: 'Bonbons' })).toEqual([]);
  });

  it('sees a restart when the time since it is on goes back', () => {
    expect(statusEvents(base, { ...base, up: 3, on: false })).toEqual([{ kind: 'restart', text: 'Le sapin a redémarré' }]);
  });

  it('sees it switched off and on', () => {
    expect(statusEvents(base, { ...base, on: false })).toEqual([{ kind: 'power', text: 'Sapin éteint' }]);
    expect(statusEvents({ ...base, on: false }, base)).toEqual([{ kind: 'power', text: 'Sapin allumé' }]);
  });

  it('sees the mode changes, in French', () => {
    expect(statusEvents(base, { ...base, mode: 'file', file: 'Neige_qui_tombe' })).toEqual([{ kind: 'mode', text: 'Une animation en boucle : Neige qui tombe' }]);
    expect(statusEvents({ ...base, mode: 'effect' }, { ...base, mode: 'effect', effect: 'twinkle' })).toEqual([{ kind: 'mode', text: 'Ambiance : Étoiles' }]);
    expect(statusEvents({ ...base, mode: 'effect' }, base)).toEqual([{ kind: 'mode', text: 'Programme automatique' }]);
  });
});

describe('EventsService', () => {
  const service = () => new EventsService();
  // in a folder of its own: never the real data/events.json
  const cwd = process.cwd();
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'xmas-events-'));
    process.chdir(dir);
  });
  afterEach(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps the last 24 hours, most recent first, in data/events.json', () => {
    const events = service();
    const now = Date.parse('2026-12-05T20:00:00Z');
    events.add('online', 'Sapin en ligne', true, new Date(now - 25 * 3600 * 1000));
    events.add('power', 'Sapin éteint', undefined, new Date(now - 3600 * 1000));
    events.add('send', 'Programme envoyé', true, new Date(now));
    expect(events.list(new Date(now)).map((e) => e.text)).toEqual(['Programme envoyé', 'Sapin éteint']);
    expect(JSON.parse(readFileSync('data/events.json', 'utf-8'))).toHaveLength(2);
    // read back after a restart of the server
    expect(service().last(['power'])?.text).toBe('Sapin éteint');
  });
});
