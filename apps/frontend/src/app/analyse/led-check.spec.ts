import { Point } from '@xmas-leds/api-interfaces';
import { facesSeen, findSuspects, interpolate } from './led-check';

// a wire going up regularly
const line = (n: number): Point[] => [...Array(n).keys()].map((i) => ({ x: 0, y: 0, z: i * 0.1 }));

describe('findSuspects', () => {
  it('finds nothing on a regular wire', () => {
    expect(findSuspects(line(20))).toEqual([]);
  });

  it('finds a led far from both neighbors, not its neighbors', () => {
    const points = line(20);
    points[7] = { x: 1, y: 0, z: 0.7 };
    const suspects = findSuspects(points);
    expect(suspects.map((s) => s.index)).toEqual([7]);
    expect(suspects[0].reason).toContain('plus loin de ses voisines');
  });

  it('lists the leds not placed at the end', () => {
    const points = line(20);
    points[3] = { x: NaN, y: NaN, z: NaN };
    points[12] = { x: 0.8, y: 0, z: 1.2 };
    expect(findSuspects(points).map((s) => s.index)).toEqual([12, 3]);
  });

  it('is stricter with a led seen on few faces', () => {
    const points = line(20);
    points[5] = { x: 0.25, y: 0, z: 0.5 }; // 2.5 times the usual distance
    expect(findSuspects(points)).toEqual([]);
    const faces = points.map((_, i) => (i === 5 ? 2 : 4));
    const suspects = findSuspects(points, faces);
    expect(suspects.map((s) => s.index)).toEqual([5]);
    expect(suspects[0].reason).toContain('vue sur 2 faces');
  });

  it('forgets the leds the user kept', () => {
    const points = line(20);
    points[7] = { x: 1, y: 0, z: 0.7 };
    expect(findSuspects(points, undefined, new Set([7]))).toEqual([]);
  });
});

describe('interpolate', () => {
  it('puts a led between its neighbors, in proportion', () => {
    const points = line(10);
    points[4] = { x: 5, y: 5, z: 5 };
    points[5] = { x: NaN, y: NaN, z: NaN };
    const p = interpolate(points, 4, new Set([5]));
    expect(p?.x).toBeCloseTo(0);
    expect(p?.z).toBeCloseTo(0.4);
  });

  it('copies the only neighbor at an end of the wire', () => {
    expect(interpolate(line(5), 0)).toEqual({ x: 0, y: 0, z: 0.1 });
  });
});

describe('facesSeen', () => {
  it('counts the faces where each led was seen', () => {
    const f = {};
    expect(facesSeen([[f, null], [f, f], [null, null], [f, null]], 2)).toEqual([3, 1]);
    expect(facesSeen([[f], [], [], []], 2)).toBeUndefined();
  });
});
