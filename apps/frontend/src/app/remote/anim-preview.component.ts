import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, inject, input, output, viewChild } from '@angular/core';
import { LedAnimPreview, Point } from '@xmas-leds/api-interfaces';
import { RemoteService } from './remote.service';

/**
 * Animated preview of an animation, drawn on a canvas with the leds at their
 * position on the tree (front view). Loaded only when the tile is visible.
 */
@Component({
  selector: 'xmas-leds-anim-preview',
  template: `<canvas #canvas [class.hidden]="!loaded"></canvas>`,
  styles: [
    `
      :host {
        position: absolute;
        inset: 0;
      }
      canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .hidden {
        visibility: hidden;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AnimPreviewComponent implements AfterViewInit, OnDestroy {
  private remoteService = inject(RemoteService);
  private zone = inject(NgZone);
  private host = inject(ElementRef<HTMLElement>);

  name = input.required<string>();
  points = input<Point[]>([]);
  // room left at the bottom (for a name written over the preview), in css pixels
  bottom = input(0);
  // dot size factor (bigger on the large live preview)
  dotScale = input(1);
  // the tree is paused: the preview keeps its image
  paused = input(false);
  loadedPreview = output<LedAnimPreview>();

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  loaded = false;
  private preview?: LedAnimPreview;
  private frames: Uint8Array[] = [];
  private positions: { x: number; y: number }[] = [];
  private positionsFrom = -1; // number of points used for the layout (they can arrive after the preview)
  private observer?: IntersectionObserver;
  private timer?: ReturnType<typeof setInterval>;
  private frame = 0;
  private visible = false;

  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.load();
      return;
    }
    this.observer = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      if (this.visible) {
        if (!this.preview) this.load();
        else this.start();
      } else {
        this.stop();
      }
    });
    this.observer.observe(this.host.nativeElement);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.stop();
  }

  private async load() {
    this.preview = await this.remoteService.getPreview(this.name());
    if (!this.preview || this.preview.leds === 0) {
      return;
    }
    this.frames = this.preview.frames.map((f) => Uint8Array.from(atob(f), (c) => c.charCodeAt(0)));
    this.loaded = true;
    this.loadedPreview.emit(this.preview);
    if (this.visible || !this.observer) this.start();
  }

  // led positions in a 0-1 square: the captured positions, or a simple zigzag without capture
  private layout(count: number): { x: number; y: number }[] {
    const pts = this.points();
    if (pts.length >= count) {
      const xs = pts.map((p) => p.x);
      const zs = pts.map((p) => p.z);
      const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      return pts.slice(0, count).map((p) => ({
        x: maxX > minX ? (p.x - minX) / (maxX - minX) : 0.5,
        y: maxZ > minZ ? 1 - (p.z - minZ) / (maxZ - minZ) : 0.5,
      }));
    }
    const cols = Math.ceil(Math.sqrt(count * 1.5));
    const rows = Math.ceil(count / cols);
    return Array.from({ length: count }, (_, i) => {
      const r = Math.floor(i / cols);
      const c = r % 2 ? cols - 1 - (i % cols) : i % cols;
      return { x: cols > 1 ? c / (cols - 1) : 0.5, y: rows > 1 ? 1 - r / (rows - 1) : 0.5 };
    });
  }

  private start() {
    if (this.timer || !this.preview || !this.loaded) return;
    // outside Angular: no change detection 10 times a second for each tile
    this.zone.runOutsideAngular(() => {
      this.draw();
      if (this.frames.length > 1) {
        this.timer = setInterval(() => this.draw(), this.preview?.frameMs ?? 100);
      }
    });
  }

  private stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private draw() {
    const canvas = this.canvas().nativeElement;
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth * ratio;
    const h = canvas.clientHeight * ratio;
    if (w === 0 || h === 0) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, w, h);
    if (this.positionsFrom !== this.points().length && this.preview) {
      this.positions = this.layout(this.preview.leds);
      this.positionsFrom = this.points().length;
    }
    const frame = this.frames[this.frame % this.frames.length];
    if (!this.paused()) this.frame++;

    // keep the tree proportions in the middle of the tile, leave room for the name at the bottom
    const pad = 8 * ratio;
    const areaH = h - 2 * pad - this.bottom() * ratio;
    const size = Math.min(w - 2 * pad, areaH);
    const left = (w - size) / 2;
    const top = pad;
    const radius = Math.max(1.2 * ratio, (size / Math.sqrt(this.positions.length)) * 0.15 * this.dotScale());

    // round leds that shine: a soft halo, then a bright core (added to what is behind)
    ctx.globalCompositeOperation = 'lighter';
    this.positions.forEach((p, i) => {
      const r = frame[i * 3];
      const g = frame[i * 3 + 1];
      const b = frame[i * 3 + 2];
      if (r + g + b === 0) return;
      const x = left + p.x * size;
      const y = top + p.y * size;
      ctx.fillStyle = `rgba(${r},${g},${b},0.18)`;
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${r},${g},${b},0.3)`;
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}
