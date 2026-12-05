import { LedAnimPreview } from '@xmas-leds/api-interfaces';

// at most this long, this many frames (a preview, not the whole animation)
const MAX_DURATION_MS = 8000;
const MAX_FRAMES = 60;
const MIN_FRAME_MS = 100;

interface CsvLine {
  duration: number;
  leds: [number, number, number, number][];
}

function parseCsv(content: string): CsvLine[] {
  const lines: CsvLine[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const parts = line.split(',').map((s) => s.trim());
    const duration = +parts[0];
    if (!Number.isFinite(duration)) continue;
    const leds: [number, number, number, number][] = [];
    for (const p of parts.slice(1)) {
      const n = p.split(/\s+/).map((v) => +v);
      if (n.length === 4 && n.every((v) => Number.isFinite(v))) {
        leds.push([n[0], n[1], n[2], n[3]]);
      }
    }
    lines.push({ duration: Math.max(0, duration), leds });
  }
  return lines;
}

/**
 * Sample an animation (CSV content: "duration, idx r g b, idx r g b, ...") into
 * full strip frames. Each line only changes some leds, so the state is cumulative.
 */
export function buildAnimPreview(content: string): LedAnimPreview {
  const lines = parseCsv(content);
  let leds = 0;
  let total = 0;
  for (const l of lines) {
    total += l.duration;
    for (const [i] of l.leds) leds = Math.max(leds, i + 1);
  }
  const duration = Math.min(total, MAX_DURATION_MS);
  const frameMs = Math.max(MIN_FRAME_MS, Math.ceil(duration / MAX_FRAMES));
  const frameCount = Math.max(1, Math.min(MAX_FRAMES, Math.floor(duration / frameMs)));

  const state = new Uint8Array(leds * 3);
  const raw: Uint8Array[] = [];
  let lineIndex = 0;
  let lineStart = 0;
  for (let f = 0; f < frameCount; f++) {
    const t = f * frameMs;
    // apply every line started at t
    while (lineIndex < lines.length && lineStart <= t) {
      for (const [i, r, g, b] of lines[lineIndex].leds) {
        if (i >= 0 && i < leds) {
          state.set([r, g, b], i * 3);
        }
      }
      lineStart += lines[lineIndex].duration;
      lineIndex++;
    }
    raw.push(state.slice());
  }

  // the animations are often dimmed (power supply divisor): bring them back to full brightness
  let max = 0;
  for (const frame of raw) for (const v of frame) if (v > max) max = v;
  const factor = max > 0 ? 255 / max : 1;

  const frames = raw.map((frame) => Buffer.from(frame.map((v) => Math.min(255, Math.round(v * factor)))).toString('base64'));
  return { frameMs, leds, frames, durationMs: total };
}
