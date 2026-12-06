import { Point } from '@xmas-leds/api-interfaces';

// Check of the calibration (#101): the leds that look badly placed, and how to fix them

export interface SuspectLed {
  index: number;
  // how far it is from its neighbors in the wire, compared with the usual distance (NaN: not placed)
  ratio: number;
  // on how many faces it was seen (undefined: unknown)
  faces?: number;
  reason: string;
}

// a led this many times farther from both its neighbors than usual is suspect
export const FAR_RATIO = 3;
// seen on few faces and somewhat far: suspect too
export const FEW_FACES = 2;
export const FEW_FACES_RATIO = 2;

export const isPlaced = (p: Point | undefined) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// distance to the closest placed led before / after, per led of the wire between them
function neighborGaps(points: Point[], i: number): number[] {
  const gaps: number[] = [];
  for (const dir of [-1, 1]) {
    for (let j = i + dir; j >= 0 && j < points.length; j += dir) {
      if (isPlaced(points[j])) {
        gaps.push(distance(points[i], points[j]) / Math.abs(i - j));
        break;
      }
    }
  }
  return gaps;
}

/**
 * The leds that look badly placed: not placed at all, far from both neighbors in the wire,
 * or seen on few faces and somewhat far. The farthest first, the ones not placed at the end.
 * faces[i]: on how many faces led i was seen (optional)
 */
export function findSuspects(points: Point[], faces?: number[], ignored: ReadonlySet<number> = new Set()): SuspectLed[] {
  // the usual distance between two leds next to each other in the wire
  const steps: number[] = [];
  for (let i = 1; i < points.length; i++) {
    if (isPlaced(points[i]) && isPlaced(points[i - 1])) steps.push(distance(points[i], points[i - 1]));
  }
  const usual = median(steps);

  const suspects: SuspectLed[] = [];
  points.forEach((p, index) => {
    if (ignored.has(index)) return;
    const seen = faces?.[index];
    const facesText = seen === undefined ? '' : ` · vue sur ${seen} face${seen > 1 ? 's' : ''}`;
    if (!isPlaced(p)) {
      suspects.push({ index, ratio: NaN, faces: seen, reason: `non repérée${facesText}` });
      return;
    }
    const gaps = neighborGaps(points, index);
    if (gaps.length === 0 || !(usual > 0)) return;
    const ratio = Math.min(...gaps) / usual;
    const few = seen !== undefined && seen <= FEW_FACES;
    if (ratio > FAR_RATIO || (few && ratio > FEW_FACES_RATIO)) {
      const times = ratio.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      suspects.push({ index, ratio, faces: seen, reason: `${times}× plus loin de ses voisines que d'habitude${facesText}` });
    }
  });
  return suspects.sort((a, b) => (Number.isNaN(a.ratio) ? 1 : 0) - (Number.isNaN(b.ratio) ? 1 : 0) || b.ratio - a.ratio);
}

/**
 * The position of led i between its neighbors in the wire (placed and not suspect),
 * in proportion to their distance in the wire; undefined if it has none.
 */
export function interpolate(points: Point[], i: number, avoid: ReadonlySet<number> = new Set()): Point | undefined {
  const usable = (j: number) => j !== i && !avoid.has(j) && isPlaced(points[j]);
  let before = -1;
  for (let j = i - 1; j >= 0; j--) if (usable(j)) { before = j; break; }
  let after = -1;
  for (let j = i + 1; j < points.length; j++) if (usable(j)) { after = j; break; }
  if (before < 0 && after < 0) return undefined;
  if (before < 0) return { ...points[after] };
  if (after < 0) return { ...points[before] };
  const t = (i - before) / (after - before);
  const a = points[before];
  const b = points[after];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

// on how many faces each led was seen (found[face][led], null: not seen); undefined without the 4 faces
export function facesSeen(found: (unknown | null)[][], ledCount: number): number[] | undefined {
  if (found.length < 4 || found.some((face) => (face?.length ?? 0) < ledCount)) return undefined;
  return [...Array(ledCount).keys()].map((i) => found.filter((face) => !!face[i]).length);
}
