// Readable labels for the board fields of the tree status (#97)

// WiFi signal: "−61 dBm · bon"
export function wifiLabel(rssi?: number): string {
  if (rssi === undefined || rssi === 0) return '';
  const quality = rssi >= -55 ? 'excellent' : rssi >= -67 ? 'bon' : rssi >= -75 ? 'moyen' : 'faible';
  return `${String(rssi).replace('-', '−')} dBm · ${quality}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// date of the build given by the compiler ("Dec  5 2026 18:30:00"), undefined when not readable
export function firmwareBuildDate(fwBuild?: string): Date | undefined {
  const m = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{4})\s+(\d{2}):(\d{2})/.exec(fwBuild ?? '');
  const month = m ? MONTHS.indexOf(m[1]) : -1;
  if (!m || month < 0) return undefined;
  return new Date(+m[3], month, +m[2], +m[4], +m[5]);
}

// firmware: "1.5 · du 5 déc. 2026"
export function firmwareLabel(fw?: string, fwBuild?: string): string {
  if (!fw) return '';
  const date = firmwareBuildDate(fwBuild);
  return date ? `${fw} · du ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}` : fw;
}
