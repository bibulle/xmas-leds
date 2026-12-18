import { Color, LedAnimOption, LedAnimOptionColor, LedAnimOptionEmpty, LedAnimOptionNum, Point } from '@xmas-leds/api-interfaces';
import { LedAnimationAbstract } from './led-animation-abstract';
import { FrameWriter, frac, seededRandom, treeGeometry } from './led-animation-utils';

interface Flake {
  x: number;
  y: number;
  phase: number; // where it starts its fall, in [0, 1)
  falls: number; // number of falls per loop (an integer: the animation loops without a jump)
  sway: number; // phase of the swing
  swayCount: number; // swings per loop (an integer too)
}

/**
 * Snowflakes falling through the tree: each flake is a point moving down in 3D,
 * the leds near it light up (softly, with the distance). The animation loops.
 */
export class LedAnimationSnow extends LedAnimationAbstract {
  override type = 'Snow';

  override options: LedAnimOption[] = [
    new LedAnimOptionNum('Duration', 8000, 2000, 30000, 'ms'),
    new LedAnimOptionNum('Nb step', 200, 20, 600, ''),
    new LedAnimOptionNum('Nb flakes', 12, 1, 60, ''),
    new LedAnimOptionNum('Flake size', 12, 3, 40, '%'),
    new LedAnimOptionNum('Wind', 20, 0, 100, '%'),
    new LedAnimOptionNum('Snow ground', 15, 0, 60, '%'),
    new LedAnimOptionEmpty(),
    new LedAnimOptionColor('Color Snow', new Color(255, 255, 255)),
    new LedAnimOptionColor('Color Sky', new Color(0, 0, 20)),
  ];

  // seed of the random generator (a new one for each calculation)
  seed?: number;

  calculateInternal = (points: Point[]) => {
    this.clearFile();
    const duration = this.getOption('Duration') as number;
    const nbStep = Math.max(1, this.getOption('Nb step') as number);
    const nbFlakes = this.getOption('Nb flakes') as number;
    const size = (this.getOption('Flake size') as number) / 100;
    const wind = (this.getOption('Wind') as number) / 100;
    const ground = (this.getOption('Snow ground') as number) / 100;
    const colorSnow = this.getOption('Color Snow') as Color;
    const colorSky = this.getOption('Color Sky') as Color;

    if (points.length === 0) return;
    const random = seededRandom(this.seed ?? Math.floor(Math.random() * 2 ** 32));
    const geo = treeGeometry(points);
    const radius = size * geo.height;
    // the flakes start above the tree and end below it
    const top = geo.maxZ + radius;
    const fall = geo.height + 2 * radius;

    const flakes: Flake[] = Array.from({ length: nbFlakes }, () => {
      // above a led: the flake passes through the tree, not next to it
      const p = points[Math.floor(random() * points.length)];
      return {
        x: p.x + (random() - 0.5) * radius,
        y: p.y + (random() - 0.5) * radius,
        phase: random(),
        falls: random() < 0.3 ? 2 : 1,
        sway: random(),
        swayCount: 1 + Math.floor(random() * 3),
      };
    });

    const writer = new FrameWriter((d, leds) => this.saveLine(d, leds));
    for (let step = 0; step < nbStep; step++) {
      const t = step / nbStep;
      const positions = flakes.map((f) => {
        const swing = wind * radius * 2 * Math.sin(2 * Math.PI * (f.swayCount * t + f.sway));
        return {
          x: f.x + swing,
          y: f.y + swing * 0.5,
          z: top - frac(f.phase + f.falls * t) * fall,
        };
      });

      const colors = points.map((p, i) => {
        let light = 0;
        for (const f of positions) {
          const d = Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z);
          if (d < radius) light += (1 - d / radius) ** 2;
        }
        // the snow on the ground: the bottom of the tree stays a bit white
        if (ground > 0 && geo.h[i] < ground) {
          light += 0.35 * (1 - geo.h[i] / ground);
        }
        return Color.interpolate(colorSky, colorSnow, Math.min(1, light));
      });
      writer.frame(duration / nbStep, colors);
    }

    this.visuByLine();
  };
}
