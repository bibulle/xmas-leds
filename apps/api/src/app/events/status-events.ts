import { LedEvent, LedsStatus } from '@xmas-leds/api-interfaces';

const EFFECT_LABELS: Record<string, string> = {
  solid: 'Couleur fixe',
  breathing: 'Respiration',
  twinkle: 'Étoiles',
  rainbow: 'Arc-en-ciel',
  chase: 'Chenillard',
};

export type NewEvent = Omit<LedEvent, 'time'>;

const isOn = (s: LedsStatus) => s.on ?? s.animOn;
const label = (name: string) => name.replace(/_+/g, ' ').trim() || name;

// what changed between two status of the tree (#100), as events of the journal
export function statusEvents(prev: LedsStatus | undefined, next: LedsStatus): NewEvent[] {
  if (!prev) return [];
  // the time since it is on went back: it restarted (and reloaded its state)
  if (prev.up !== undefined && next.up !== undefined && next.up < prev.up) {
    return [{ kind: 'restart', text: 'Le sapin a redémarré' }];
  }
  const events: NewEvent[] = [];
  const wasOn = isOn(prev);
  const on = isOn(next);
  if (wasOn !== undefined && on !== undefined && wasOn !== on) {
    events.push({ kind: 'power', text: on ? 'Sapin allumé' : 'Sapin éteint' });
  }
  if (on && next.mode) {
    const changed =
      next.mode !== prev.mode || (next.mode === 'file' && next.file !== prev.file) || (next.mode === 'effect' && next.effect !== prev.effect);
    if (changed && prev.mode) events.push({ kind: 'mode', text: modeText(next) });
  }
  return events;
}

export function modeText(status: LedsStatus): string {
  if (status.mode === 'file') return status.file ? `Une animation en boucle : ${label(status.file)}` : 'Une animation en boucle';
  if (status.mode === 'effect') return `Ambiance : ${EFFECT_LABELS[status.effect ?? ''] ?? status.effect ?? ''}`.trim();
  return 'Programme automatique';
}
