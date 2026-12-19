import { Color, LedAnimOption, LedAnimOptionColor, LedAnimOptionEmpty, LedAnimOptionNum, Point } from '@xmas-leds/api-interfaces';
import { LedAnimationAbstract } from './led-animation-abstract';
import { FrameWriter, PeriodicNoise, frac, gradient, seededRandom, treeGeometry } from './led-animation-utils';

/**
 * A fireplace fire: flames rise from the bottom of the tree, with tongues
 * that go up and down (a noise that moves upward) and a few sparks.
 * Everything is periodic in time: the animation loops without a jump.
 */
export class LedAnimationFire extends LedAnimationAbstract {
  override type = 'Fire';

  override options: LedAnimOption[] = [
    new LedAnimOptionNum('Duration', 10000, 2000, 30000, 'ms'),
    new LedAnimOptionNum('Nb step', 250, 20, 600, ''),
    new LedAnimOptionNum('Flame height', 60, 10, 100, '%'),
    new LedAnimOptionNum('Turbulence', 60, 0, 100, '%'),
    new LedAnimOptionNum('Speed', 4, 1, 20, ''),
    new LedAnimOptionNum('Nb sparks', 4, 0, 20, ''),
    new LedAnimOptionEmpty(),
    new LedAnimOptionColor('Color Ember', new Color(150, 8, 0)),
    new LedAnimOptionColor('Color Flame', new Color(255, 70, 0)),
    new LedAnimOptionColor('Color Core', new Color(255, 190, 50)),
  ];

  // seed of the random generator (a new one for each calculation)
  seed?: number;

  readonly BLACK = new Color(0, 0, 0);

  calculateInternal = (points: Point[]) => {
    this.clearFile();
    const duration = this.getOption('Duration') as number;
    const nbStep = Math.max(1, this.getOption('Nb step') as number);
    const flameHeight = Math.max(0.05, (this.getOption('Flame height') as number) / 100);
    const turbulence = (this.getOption('Turbulence') as number) / 100;
    const speed = this.getOption('Speed') as number;
    const nbSparks = this.getOption('Nb sparks') as number;
    const stops = [this.BLACK, this.getOption('Color Ember') as Color, this.getOption('Color Flame') as Color, this.getOption('Color Core') as Color];

    if (points.length === 0) return;
    const random = seededRandom(this.seed ?? Math.floor(Math.random() * 2 ** 32));
    const geo = treeGeometry(points);

    // how many times the flames move up the noise during a loop (an integer: no jump at the end)
    const rises = Math.max(1, Math.round((speed * duration) / 1000));
    // the noise: 6 cells around the tree, 4 cells per tree height, wraps vertically after "rises" cells
    const ANGLE_CELLS = 6;
    const HEIGHT_CELLS = 4;
    const tongues = new PeriodicNoise(ANGLE_CELLS, rises, random);
    const details = new PeriodicNoise(2 * ANGLE_CELLS, 2 * rises, random);
    // the whole fire flickers a little
    const flickerCount = Math.max(1, Math.round(duration / 400));
    const flicker = new PeriodicNoise(flickerCount, 1, random);

    // sparks: they rise from the flames and fade out
    const sparks = Array.from({ length: nbSparks }, () => {
      const p = points[Math.floor(random() * points.length)];
      return { x: p.x, y: p.y, phase: random(), rises: 1 + Math.floor(random() * 2) };
    });
    const sparkRadius = 0.08 * geo.height;

    const writer = new FrameWriter((d, leds) => this.saveLine(d, leds));
    for (let step = 0; step < nbStep; step++) {
      const t = step / nbStep;
      const flick = 0.85 + 0.3 * flicker.get(t * flickerCount, 0);

      const sparkPos = sparks.map((s) => {
        const life = frac(s.phase + s.rises * t);
        return {
          x: s.x,
          y: s.y,
          z: geo.minZ + geo.height * (flameHeight * 0.6 + life * (1 - flameHeight * 0.6)),
          strength: 1 - life,
        };
      });

      const colors = points.map((p, i) => {
        const h = geo.h[i];
        const u = geo.angle[i] * ANGLE_CELLS;
        // the noise moves up: v decreases with the time
        const v = (h * HEIGHT_CELLS) / flameHeight - t * rises;
        const n = 0.65 * tongues.get(u, v) + 0.35 * details.get(2 * u, 2 * v);
        let heat = flick * (1.15 - h / flameHeight) + (n - 0.5) * 1.6 * turbulence;

        for (const s of sparkPos) {
          const d = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
          if (d < sparkRadius) heat = Math.max(heat, 0.75 * s.strength * (1 - d / sparkRadius));
        }
        return gradient(stops, heat);
      });
      writer.frame(duration / nbStep, colors);
    }

    this.visuByLine();
  };
}
