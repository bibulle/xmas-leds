import { Color, Led, Line, Point } from '@xmas-leds/api-interfaces';
import { AnimationService } from './animation.service';
import { LedAnimationFire } from './led-animation-fire';
import { LedAnimationSnow } from './led-animation-snow';
import { FrameWriter, PeriodicNoise, gradient, seededRandom, treeGeometry } from './led-animation-utils';

// a small cone of leds, like a tree
function tree(count = 100): Point[] {
  const random = seededRandom(1);
  return Array.from({ length: count }, () => {
    const z = random() * 2;
    const r = (1 - z / 2) * random();
    const a = random() * 2 * Math.PI;
    return new Point(r * Math.cos(a), r * Math.sin(a), z);
  });
}

// the colors of every led after each line (a line only holds the leds that change)
function states(lines: Line[], count: number): Color[][] {
  const state: Color[] = Array.from({ length: count }, () => new Color(0, 0, 0));
  return lines.map((line) => {
    line.leds.forEach((l) => (state[l.index] = new Color(l.r, l.g, l.b)));
    return [...state];
  });
}

const service = { visuByLine: jest.fn() } as unknown as AnimationService;

describe('led-animation-utils', () => {
  it('the noise wraps on its periods', () => {
    const noise = new PeriodicNoise(4, 3, seededRandom(2));
    for (const [u, v] of [
      [0.3, 0.7],
      [2.5, 1.2],
    ]) {
      expect(noise.get(u + 4, v)).toBeCloseTo(noise.get(u, v));
      expect(noise.get(u, v + 3)).toBeCloseTo(noise.get(u, v));
      expect(noise.get(u, v - 6)).toBeCloseTo(noise.get(u, v));
    }
  });

  it('gradient goes through the stops', () => {
    const stops = [new Color(0, 0, 0), new Color(255, 0, 0), new Color(255, 255, 0)];
    expect(gradient(stops, -1)).toEqual(new Color(0, 0, 0));
    expect(gradient(stops, 0.5)).toEqual(new Color(255, 0, 0));
    expect(gradient(stops, 2)).toEqual(new Color(255, 255, 0));
  });

  it('the geometry gives heights from 0 to 1', () => {
    const geo = treeGeometry([new Point(0, 0, 1), new Point(1, 0, 3), new Point(-1, 0, 2)]);
    expect(geo.h).toEqual([0, 1, 0.5]);
    expect(geo.height).toBe(2);
  });

  it('the frame writer only keeps the leds that changed', () => {
    const lines: { d: number; leds: Led[] }[] = [];
    const writer = new FrameWriter((d, leds) => lines.push({ d, leds }));
    const red = new Color(255, 0, 0);
    const black = new Color(0, 0, 0);
    writer.frame(40.4, [red, black]);
    writer.frame(40.4, [red, red]);
    expect(lines[0]).toEqual({ d: 40, leds: [{ index: 0, r: 255, g: 0, b: 0 }, { index: 1, r: 0, g: 0, b: 0 }] });
    expect(lines[1].leds).toEqual([{ index: 1, r: 255, g: 0, b: 0 }]);
  });
});

describe.each([
  ['Snow', () => new LedAnimationSnow('Snow', service)],
  ['Fire', () => new LedAnimationFire('Fire', service)],
])('%s generator', (_name, create) => {
  const points = tree();

  it('gives one line per step, the first one with every led', async () => {
    const anim = create();
    anim.seed = 42;
    await anim.calculate(points);
    expect(anim.lines).toHaveLength(anim.getOption('Nb step') as number);
    expect(anim.lines[0].leds).toHaveLength(points.length);
    const total = anim.lines.reduce((t, l) => t + l.duration, 0);
    expect(Math.abs(total - (anim.getOption('Duration') as number))).toBeLessThanOrEqual(anim.lines.length);
  });

  it('moves (the leds change during the animation)', async () => {
    const anim = create();
    anim.seed = 42;
    await anim.calculate(points);
    const changed = anim.lines.slice(1).reduce((t, l) => t + l.leds.length, 0);
    expect(changed).toBeGreaterThan(anim.lines.length);
  });

  it('loops without a jump: the last frame is close to the first one', async () => {
    const anim = create();
    anim.seed = 7;
    await anim.calculate(points);
    const s = states(anim.lines, points.length);
    const diff = (a: Color[], b: Color[]) => a.reduce((t, c, i) => t + Math.abs(c.r - b[i].r) + Math.abs(c.g - b[i].g) + Math.abs(c.b - b[i].b), 0);
    // the jump from the end back to the start is no bigger than an ordinary step
    const steps = s.slice(1).map((frame, i) => diff(frame, s[i]));
    const meanStep = steps.reduce((t, d) => t + d, 0) / steps.length;
    expect(diff(s[0], s[s.length - 1])).toBeLessThan(3 * meanStep + 1);
  });

  it('the same seed gives the same animation', async () => {
    const a = create();
    const b = create();
    a.seed = b.seed = 3;
    await a.calculate(points);
    await b.calculate(points);
    expect(a.lines).toEqual(b.lines);
  });
});
