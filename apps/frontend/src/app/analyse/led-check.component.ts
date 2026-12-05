import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, inject } from '@angular/core';
import { Point } from '@xmas-leds/api-interfaces';
import { LedsService } from '../leds/leds.service';
import { TreeComponent } from '../tree/tree.component';
import { SuspectLed, findSuspects, interpolate, isPlaced } from './led-check';

const SUSPECT_COLOR = '#ff9f2a';
const FIXED_COLOR = '#3fb97f';
const SELECTED_COLOR = '#ffffff';

/**
 * 3D check of the calibration (#101): the leds that look badly placed, shown in orange on the tree.
 * A click (list or tree) lights the led alone on the real tree; it can be put between its neighbors in the wire.
 * The points are corrected in place: they are the ones saved afterwards.
 */
@Component({
  selector: 'xmas-leds-led-check',
  templateUrl: './led-check.component.html',
  styleUrl: './led-check.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TreeComponent],
})
export class LedCheckComponent implements OnChanges {
  private ledsService = inject(LedsService);

  // all the leds, in the order of the wire (not placed: NaN)
  @Input() points: Point[] = [];
  // on how many faces each led was seen (unknown when the positions come from the base file)
  @Input() faces?: number[];
  // a led was moved
  @Output() changed = new EventEmitter<void>();

  suspects: SuspectLed[] = [];
  selected?: number;
  // the placed leds, given to the 3D tree, and the index of each one in points
  placedPoints: Point[] = [];
  private placedIndex: number[] = [];
  highlights: Record<number, string> = {};
  // positions before the corrections, to undo them
  private originals = new Map<number, Point>();
  // leds said well placed by the user
  private kept = new Set<number>();

  ngOnChanges(): void {
    this.originals.clear();
    this.kept.clear();
    this.selected = undefined;
    this.refresh();
  }

  get fixedCount(): number {
    return this.originals.size;
  }

  get selectedSuspect(): SuspectLed | undefined {
    return this.suspects.find((s) => s.index === this.selected);
  }

  isFixed(index: number): boolean {
    return this.originals.has(index);
  }

  // ------------------------------------------------------------------
  // light it alone on the real tree to find it
  async select(index: number) {
    this.selected = this.selected === index ? undefined : index;
    this.updateHighlights();
    try {
      await this.ledsService.switchAllOff();
      if (this.selected !== undefined) await this.ledsService.switchOnALed(this.selected);
    } catch {
      // the service tells the user
    }
  }

  onTreeClick(position: number) {
    const index = this.placedIndex[position];
    if (index !== undefined) this.select(index);
  }

  // between its neighbors in the wire (the other suspects are not used)
  fix(index: number) {
    if (this.place(index)) this.done();
  }

  fixAll() {
    let moved = false;
    for (const s of this.suspects) moved = this.place(s.index) || moved;
    if (moved) this.done();
  }

  keep(index: number) {
    this.kept.add(index);
    this.done();
  }

  undoAll() {
    this.originals.forEach((p, i) => Object.assign(this.points[i], p));
    this.originals.clear();
    this.kept.clear();
    this.done();
  }

  label(index: number): string {
    return `LED ${index}`;
  }

  // ------------------------------------------------------------------
  private place(index: number): boolean {
    const avoid = new Set(this.suspects.map((s) => s.index));
    const p = interpolate(this.points, index, avoid);
    if (!p) return false;
    if (!this.originals.has(index)) this.originals.set(index, { ...this.points[index] });
    Object.assign(this.points[index], p);
    return true;
  }

  private done() {
    this.refresh();
    this.changed.emit();
  }

  private refresh() {
    this.placedIndex = [];
    this.placedPoints = [];
    this.points.forEach((p, i) => {
      if (isPlaced(p)) {
        this.placedIndex.push(i);
        this.placedPoints.push({ ...p });
      }
    });
    this.suspects = findSuspects(this.points, this.faces, new Set([...this.kept, ...this.originals.keys()]));
    this.updateHighlights();
  }

  private updateHighlights() {
    const color = new Map<number, string>();
    this.suspects.forEach((s) => color.set(s.index, SUSPECT_COLOR));
    this.originals.forEach((_, i) => color.set(i, FIXED_COLOR));
    if (this.selected !== undefined) color.set(this.selected, SELECTED_COLOR);
    const highlights: Record<number, string> = {};
    this.placedIndex.forEach((led, position) => {
      const c = color.get(led);
      if (c) highlights[position] = c;
    });
    this.highlights = highlights;
  }
}
