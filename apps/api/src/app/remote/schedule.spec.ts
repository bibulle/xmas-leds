import { activeSlot, LedSchedule, minutesToTime, scheduleError, scheduleFromTree, scheduleToTree } from '@xmas-leds/api-interfaces';

const schedule: LedSchedule = {
  enabled: true,
  slots: [
    { start: '07:00', end: '09:00', brightness: 40 },
    { start: '17:00', end: '22:00', brightness: 100 },
    { start: '22:00', end: '00:30', brightness: 25 },
  ],
};

describe('schedule', () => {
  it('is sent to the tree as HHMM-HHMM-BBB', () => {
    expect(scheduleToTree(schedule)).toBe('0700-0900-102;1700-2200-255;2200-0030-64');
    expect(scheduleToTree({ enabled: false, slots: [] })).toBe('');
  });

  it('is read back from the tree', () => {
    expect(scheduleFromTree('0700-0900-102;2200-0030-64')).toEqual([
      { start: '07:00', end: '09:00', brightness: 40 },
      { start: '22:00', end: '00:30', brightness: 25 },
    ]);
    expect(scheduleFromTree('')).toEqual([]);
  });

  it('checks the slots', () => {
    expect(scheduleError(schedule)).toBeUndefined();
    expect(scheduleError({ enabled: true, slots: [{ start: '7:00', end: '09:00', brightness: 40 }] })).toBe('Plage 1 : heure invalide');
    expect(scheduleError({ enabled: true, slots: [{ start: '09:00', end: '09:00', brightness: 40 }] })).toContain('même heure');
    expect(scheduleError({ enabled: true, slots: [{ start: '09:00', end: '10:00', brightness: 2 }] })).toContain('luminosité');
    expect(scheduleError({ enabled: true, slots: Array(9).fill({ start: '09:00', end: '10:00', brightness: 50 }) })).toBe('Au plus 8 plages');
    expect(scheduleError(undefined)).toBe('Planning invalide');
  });

  it('finds the active slot, also past midnight', () => {
    expect(activeSlot(schedule.slots, 8 * 60)).toBe(0);
    expect(activeSlot(schedule.slots, 9 * 60)).toBe(-1);
    expect(activeSlot(schedule.slots, 22 * 60)).toBe(2);
    expect(activeSlot(schedule.slots, 15)).toBe(2);
    expect(activeSlot(schedule.slots, 40)).toBe(-1);
  });

  it('writes times', () => {
    expect(minutesToTime(0)).toBe('00:00');
    expect(minutesToTime(1439)).toBe('23:59');
    expect(minutesToTime(1440 + 90)).toBe('01:30');
  });
});
