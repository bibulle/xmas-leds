import { firmwareBuildDate, firmwareLabel, wifiLabel } from './tree-info';

describe('tree info labels', () => {
  it('describes the WiFi signal', () => {
    expect(wifiLabel(-50)).toBe('−50 dBm · excellent');
    expect(wifiLabel(-61)).toBe('−61 dBm · bon');
    expect(wifiLabel(-70)).toBe('−70 dBm · moyen');
    expect(wifiLabel(-82)).toBe('−82 dBm · faible');
    expect(wifiLabel(undefined)).toBe('');
    // 0: not connected
    expect(wifiLabel(0)).toBe('');
  });

  it('reads the build date of the compiler', () => {
    expect(firmwareBuildDate('Dec  5 2026 18:30:00')).toEqual(new Date(2026, 11, 5, 18, 30));
    expect(firmwareBuildDate('Jan 12 2027 08:05:59')).toEqual(new Date(2027, 0, 12, 8, 5));
    expect(firmwareBuildDate('nonsense')).toBeUndefined();
    expect(firmwareBuildDate(undefined)).toBeUndefined();
  });

  it('describes the firmware', () => {
    expect(firmwareLabel('1.5', 'Dec  5 2026 18:30:00')).toBe('1.5 · du 5 déc. 2026');
    expect(firmwareLabel('1.5', '')).toBe('1.5');
    expect(firmwareLabel(undefined, 'Dec  5 2026 18:30:00')).toBe('');
  });
});
