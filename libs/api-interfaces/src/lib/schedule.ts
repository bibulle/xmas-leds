// Planning of the tree (#98): time slots when it is on, with a brightness per slot.
// The tree follows it by itself; it receives it as "HHMM-HHMM-BBB;..." (brightness 0-255).

export interface ScheduleSlot {
  start: string; // "HH:MM"
  end: string; // "HH:MM" (before start: the slot goes past midnight)
  brightness: number; // % (5-100)
}

export interface LedSchedule {
  enabled: boolean;
  slots: ScheduleSlot[];
}

export const SCHEDULE_MAX_SLOTS = 8;
export const SCHEDULE_MIN_BRIGHTNESS = 5;

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$|^24:00$/;

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// an error message in French, undefined when the planning is valid
export function scheduleError(schedule: LedSchedule | undefined): string | undefined {
  if (!schedule || typeof schedule.enabled !== 'boolean' || !Array.isArray(schedule.slots)) return 'Planning invalide';
  if (schedule.slots.length > SCHEDULE_MAX_SLOTS) return `Au plus ${SCHEDULE_MAX_SLOTS} plages`;
  for (const [i, slot] of schedule.slots.entries()) {
    const n = i + 1;
    if (!slot || !TIME.test(slot.start) || !TIME.test(slot.end)) return `Plage ${n} : heure invalide`;
    if (timeToMinutes(slot.start) % 1440 === timeToMinutes(slot.end) % 1440) return `Plage ${n} : le début et la fin sont à la même heure`;
    if (!Number.isInteger(slot.brightness) || slot.brightness < SCHEDULE_MIN_BRIGHTNESS || slot.brightness > 100) {
      return `Plage ${n} : luminosité entre ${SCHEDULE_MIN_BRIGHTNESS} et 100 %`;
    }
  }
  return undefined;
}

// slots as the tree wants them: "0700-0900-102;1700-2200-255"
export function scheduleToTree(schedule: LedSchedule): string {
  const hhmm = (t: string) => t.replace(':', '');
  return schedule.slots.map((s) => `${hhmm(s.start)}-${hhmm(s.end)}-${Math.round((255 * s.brightness) / 100)}`).join(';');
}

// the slots given back by the tree (in its status)
export function scheduleFromTree(text: string): ScheduleSlot[] {
  return text
    .split(';')
    .filter(Boolean)
    .map((item) => {
      const [start, end, b] = item.split('-');
      const time = (t: string) => `${t.slice(0, 2)}:${t.slice(2, 4)}`;
      return { start: time(start), end: time(end), brightness: Math.round((100 * Number(b)) / 255) };
    });
}

// the slot active at this time of the day (minutes since midnight), -1 if none
export function activeSlot(slots: ScheduleSlot[], minutes: number): number {
  return slots.findIndex((s) => {
    const start = timeToMinutes(s.start) % 1440;
    const end = timeToMinutes(s.end) % 1440;
    return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
  });
}
