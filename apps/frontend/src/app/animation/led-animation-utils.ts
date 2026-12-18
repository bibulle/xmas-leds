import { Color, Led, Point } from '@xmas-leds/api-interfaces';

// Helpers shared by the 3D generators (Snow, Fire)

// a random generator that can be seeded (mulberry32): the same seed gives the same animation
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// fractional part, always in [0, 1)
export function frac(v: number): number {
  return v - Math.floor(v);
}

// size of the tree and position of each led in it
export interface TreeGeometry {
  minZ: number;
  maxZ: number;
  height: number;
  centerX: number;
  centerY: number;
  // per led: height in [0, 1] (0 = bottom) and angle around the trunk in [0, 1)
  h: number[];
  angle: number[];
}

export function treeGeometry(points: Point[]): TreeGeometry {
  const range = (values: number[]) => values.reduce(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity]);
  const [minX, maxX] = range(points.map((p) => p.x));
  const [minY, maxY] = range(points.map((p) => p.y));
  const [minZ, maxZ] = range(points.map((p) => p.z));
  const height = maxZ - minZ || 1;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    minZ,
    maxZ,
    height,
    centerX,
    centerY,
    h: points.map((p) => (p.z - minZ) / height),
    angle: points.map((p) => frac(Math.atan2(p.y - centerY, p.x - centerX) / (2 * Math.PI))),
  };
}

// value noise on a grid that wraps (period in cells): noise(u + pu, v) = noise(u, v + pv) = noise(u, v)
// used to make animations that loop without a jump
export class PeriodicNoise {
  private values: number[];

  constructor(private pu: number, private pv: number, random: () => number) {
    this.pu = Math.max(1, Math.round(pu));
    this.pv = Math.max(1, Math.round(pv));
    this.values = Array.from({ length: this.pu * this.pv }, () => random());
  }

  private at(i: number, j: number): number {
    const u = ((i % this.pu) + this.pu) % this.pu;
    const v = ((j % this.pv) + this.pv) % this.pv;
    return this.values[v * this.pu + u];
  }

  // in [0, 1]
  get(u: number, v: number): number {
    const i = Math.floor(u);
    const j = Math.floor(v);
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const fu = smooth(u - i);
    const fv = smooth(v - j);
    const a = this.at(i, j) + (this.at(i + 1, j) - this.at(i, j)) * fu;
    const b = this.at(i, j + 1) + (this.at(i + 1, j + 1) - this.at(i, j + 1)) * fu;
    return a + (b - a) * fv;
  }
}

// colors along a gradient: stops[0] at 0, the last one at 1
export function gradient(stops: Color[], t: number): Color {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  return Color.interpolate(stops[i], stops[i + 1], x - i);
}

// writes full frames as lines that only hold the leds that changed
// (the first frame holds every led: the tree may come from another animation)
export class FrameWriter {
  private previous: Color[] = [];

  constructor(private save: (duration: number, leds: Led[]) => void) {}

  frame(duration: number, colors: Color[]) {
    const leds: Led[] = [];
    colors.forEach((c, index) => {
      const p = this.previous[index];
      if (!p || p.r !== c.r || p.g !== c.g || p.b !== c.b) {
        leds.push({ index, r: c.r, g: c.g, b: c.b });
      }
    });
    this.previous = colors;
    this.save(Math.max(1, Math.round(duration)), leds);
  }
}
