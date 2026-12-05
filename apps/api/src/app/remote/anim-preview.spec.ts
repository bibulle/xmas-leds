import { buildAnimPreview } from './anim-preview';

const decode = (s: string) => [...Buffer.from(s, 'base64')];

describe('buildAnimPreview', () => {
  it('keeps the leds that are not changed by a line (cumulative state)', () => {
    const p = buildAnimPreview('# comment\n200, 0 10 0 0, 1 0 10 0\n200, 1 0 0 10\n');
    expect(p.leds).toBe(2);
    expect(p.frameMs).toBe(100);
    expect(p.frames.length).toBe(4);
    expect(p.durationMs).toBe(400);
    // brightness normalized: 10 -> 255
    expect(decode(p.frames[0])).toEqual([255, 0, 0, 0, 255, 0]);
    expect(decode(p.frames[1])).toEqual([255, 0, 0, 0, 255, 0]);
    expect(decode(p.frames[2])).toEqual([255, 0, 0, 0, 0, 255]);
  });

  it('limits the number of frames of a long animation', () => {
    const csv = Array.from({ length: 1000 }, (_, i) => `100, ${i % 3} 255 255 255`).join('\n');
    const p = buildAnimPreview(csv);
    expect(p.frames.length).toBeLessThanOrEqual(60);
    expect(p.frameMs * p.frames.length).toBeLessThanOrEqual(8000);
    // the real length, not the preview one
    expect(p.durationMs).toBe(100000);
  });

  it('survives an empty or broken file', () => {
    expect(buildAnimPreview('').frames.length).toBe(1);
    expect(buildAnimPreview('abc\n100, x y\n').leds).toBe(0);
  });
});
