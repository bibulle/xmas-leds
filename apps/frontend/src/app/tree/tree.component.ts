import { AfterViewInit, Component, ElementRef, EventEmitter, Input, Output, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { Point } from '@xmas-leds/api-interfaces';
import * as THREE from 'three';
import { Subscription } from 'rxjs';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointsService } from '../points/points.service';
import { AnimationService } from '../animation/animation.service';

export type TreeView = '3d' | 'front' | 'top';

@Component({
    selector: 'xmas-leds-tree',
    templateUrl: './tree.component.html',
    styleUrls: ['./tree.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager
})
export class TreeComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {
  private pointsService = inject(PointsService);
  private animationService = inject(AnimationService);

  @ViewChild('canvas')
  private canvasRef: ElementRef | undefined;

  @Input() public points: Point[] = [];
  // fill the host element (its size is given by the page), otherwise a square of the canvas height
  @Input() public fill = false;
  // 3d: turning slowly, front / top: fixed
  @Input() public view: TreeView = '3d';
  // leds lit in a color whatever the animation says, by index in points (#101: leds to check)
  @Input() public highlights: Record<number, string> = {};
  // a click on a led (not a drag to turn the tree): its index in points (#101)
  @Output() public ledClick = new EventEmitter<number>();

  private cameraX = 100;
  private cameraY = 20;
  private cameraZ = 50;
  private fieldOfView = 1;
  private nearClippingPlane = 1;
  private farClippingPlane = 1000;

  private BACK_COLOR = new THREE.Color(0.043, 0.059, 0.078); // #0B0F14
  // an led switched off: a small grey dot (added to the background)
  private EMPTY_COLOR = new THREE.Color(0.14, 0.14, 0.14);
  private target = new THREE.Vector3(0, 0, 0);
  private distance = Math.hypot(100, 20, 50);
  private resizeObserver?: ResizeObserver;
  private frame = 0;
  // led size in pixels (of the drawing buffer): a small dot when off, a round light with its halo when on
  private offSize = 3 * devicePixelRatio;
  private onSize = 20 * devicePixelRatio;
  private colorSubscription?: Subscription;

  private camera!: THREE.PerspectiveCamera;
  // all the leds in one object: position, color, size and lit state of each one
  private leds?: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ledCount = 0;
  private controls: OrbitControls | undefined;

  private get canvas(): HTMLCanvasElement {
    return this.canvasRef?.nativeElement;
  }

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;

  /**
   * Animate the tree
   *
   * @private
   * @memberof CubeComponent
   */
  private animateScene() {
    this.controls?.update();
  }

  /**
   * Create the scene
   *
   * @private
   * @memberof CubeComponent
   */
  private createScene() {
    // console.log('createScene');

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = this.BACK_COLOR;

    // rendere
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true });
    this.renderer.setPixelRatio(devicePixelRatio);
    if (this.fill) {
      this.resize();
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    } else {
      this.renderer.setSize(this.canvas.clientHeight, this.canvas.clientHeight);
    }
    //this.renderer.setClearColor( 0x000, 0.5 ); // second param is opacity, 0 => transparent

    // Camera
    const aspectRatio = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera = new THREE.PerspectiveCamera(this.fieldOfView, aspectRatio, this.nearClippingPlane, this.farClippingPlane);
    this.camera.up = new THREE.Vector3(0, 0, 1);
    this.camera.position.set(this.cameraX, this.cameraY, this.cameraZ);

    // orbit control
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.autoRotate = true;
    this.controls.enableDamping = true;
    this.applyView();
  }

  private resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  // camera of the view: turning around the tree, in front of it, or above it
  private applyView() {
    if (!this.camera || !this.controls) return;
    const t = this.target;
    const d = this.distance;
    if (this.view === 'top') {
      this.camera.position.set(t.x + 0.001, t.y, t.z + d);
    } else if (this.view === 'front') {
      this.camera.position.set(t.x + d, t.y, t.z);
    } else {
      this.camera.position.set(t.x + 100, t.y + 20, t.z + 50).sub(t).setLength(d).add(t);
    }
    this.controls.autoRotate = this.view === '3d';
    this.controls.target.copy(t);
    this.controls.update();
  }

  /**
   * Start the rendering loop
   */
  private startRenderingLoop() {
    this.render();
  }
  render() {
    this.frame = requestAnimationFrame(() => {
      this.render();
    });
    this.animateScene();
    this.renderer.render(this.scene, this.camera);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['view'] && !changes['view'].firstChange) {
      this.applyView();
    }
    // the same points again (a new array with the same positions): keep the camera where the user put it
    if (changes['points'] && this.samePoints(this.points)) {
      if (changes['highlights']) this.applyHighlights();
      return;
    }
    // the same leds, some moved (a led corrected, #101): only the positions change, the camera stays
    if (changes['points'] && this.leds && this.points.length === this.ledCount && this.shownPoints.length === this.ledCount) {
      this.shownPoints = this.points.map((p) => ({ ...p }));
      const positions = this.leds.geometry.getAttribute('position') as THREE.BufferAttribute;
      this.points.forEach((p, i) => positions.setXYZ(i, p.x, p.y, p.z));
      positions.needsUpdate = true;
      this.applyHighlights();
      return;
    }
    if (changes['highlights'] && !changes['points']) {
      this.applyHighlights();
    }
    if (changes['points'] && this.points.length > 0 && this.camera) {
      this.shownPoints = this.points.map((p) => ({ ...p }));
      // change the Camera
      const maxZ = this.points.reduce((p, c) => (p > c.z ? p : c.z), -Infinity);
      // console.log(maxZ);
      this.camera.lookAt(0, 0, maxZ * 0.4);
      this.camera.fov = 2 * Math.atan(maxZ / (2 * 80)) * (180 / Math.PI);
      this.camera.updateProjectionMatrix();

      this.target = new THREE.Vector3(0, 0, maxZ * 0.4);
      this.applyView();

      // the points of a previous capture
      this.disposeLeds();
      this.leds = this.createLeds(this.points);
      this.scene.add(this.leds);
      this.highlighted = [];
      this.applyHighlights();
    }
  }

  // the points on the scene
  private shownPoints: Point[] = [];

  private samePoints(points: Point[]): boolean {
    return (
      this.ledCount > 0 &&
      points.length === this.shownPoints.length &&
      points.every((p, i) => p.x === this.shownPoints[i].x && p.y === this.shownPoints[i].y && p.z === this.shownPoints[i].z)
    );
  }

  ngOnInit() {
    this.colorSubscription = this.animationService.changingColor.subscribe((l) => this.setColor(l.index, l.r, l.g, l.b));
  }

  // round leds that shine: a bright core and a soft halo of their color (added to what is behind)
  private createLeds(points: Point[]): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const n = points.length;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const sizes = new Float32Array(n).fill(this.offSize);
    const lit = new Float32Array(n);
    points.forEach((p, i) => {
      positions.set([p.x, p.y, p.z], i * 3);
      colors.set([this.EMPTY_COLOR.r, this.EMPTY_COLOR.g, this.EMPTY_COLOR.b], i * 3);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('ledColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('lit', new THREE.BufferAttribute(lit, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: `
        attribute vec3 ledColor;
        attribute float size;
        attribute float lit;
        varying vec3 vColor;
        varying float vLit;
        void main() {
          vColor = ledColor;
          vLit = lit;
          gl_PointSize = size;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vLit;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          // off: a plain round dot; on: a small core (whiter in the middle) and a halo fading out
          float core = vLit > 0.5 ? 1.0 - smoothstep(0.2, 0.3, d) : 1.0 - smoothstep(0.7, 1.0, d);
          float halo = vLit * pow(1.0 - d, 2.0) * 0.9;
          vec3 c = vColor * (core + halo) + vec3(0.35) * vLit * core * max(max(vColor.r, vColor.g), vColor.b);
          gl_FragColor = vec4(c, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ledCount = n;
    return new THREE.Points(geometry, material);
  }

  private setColor(index: number, r: number, g: number, b: number) {
    if (!this.leds || index >= this.ledCount) return;
    const geometry = this.leds.geometry;
    const colors = geometry.getAttribute('ledColor') as THREE.BufferAttribute;
    const sizes = geometry.getAttribute('size') as THREE.BufferAttribute;
    const lit = geometry.getAttribute('lit') as THREE.BufferAttribute;
    const on = r + g + b > 0;
    if (on) {
      colors.setXYZ(index, r / 255, g / 255, b / 255);
    } else {
      colors.setXYZ(index, this.EMPTY_COLOR.r, this.EMPTY_COLOR.g, this.EMPTY_COLOR.b);
    }
    sizes.setX(index, on ? this.onSize : this.offSize);
    lit.setX(index, on ? 1 : 0);
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
    lit.needsUpdate = true;
  }

  // the leds lit by highlights (to switch them off when they are not anymore)
  private highlighted: number[] = [];

  private applyHighlights() {
    if (!this.leds) return;
    const next = Object.keys(this.highlights ?? {}).map(Number);
    this.highlighted.filter((i) => !next.includes(i)).forEach((i) => this.setColor(i, 0, 0, 0));
    for (const i of next) {
      const c = new THREE.Color(this.highlights[i]);
      this.setColor(i, Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255));
    }
    this.highlighted = next;
  }

  // ===== click on a led =====
  private down?: { x: number; y: number };

  private onPointerDown = (e: PointerEvent) => (this.down = { x: e.clientX, y: e.clientY });

  private onPointerUp = (e: PointerEvent) => {
    const down = this.down;
    this.down = undefined;
    // a drag turns the tree: not a click
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || !this.ledClick.observed) return;
    const index = this.ledAt(e.clientX, e.clientY);
    if (index >= 0) this.ledClick.emit(index);
  };

  // the led drawn closest to this point of the screen (within 14 px), -1 if none
  private ledAt(clientX: number, clientY: number): number {
    if (!this.leds || !this.camera) return -1;
    const rect = this.canvas.getBoundingClientRect();
    const positions = this.leds.geometry.getAttribute('position') as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    let best = -1;
    let bestDistance = 14;
    for (let i = 0; i < this.ledCount; i++) {
      v.fromBufferAttribute(positions, i).project(this.camera);
      if (v.z > 1) continue;
      const x = rect.left + ((v.x + 1) / 2) * rect.width;
      const y = rect.top + ((1 - v.y) / 2) * rect.height;
      const d = Math.hypot(x - clientX, y - clientY);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best;
  }

  private disposeLeds() {
    if (!this.leds) return;
    this.scene.remove(this.leds);
    this.leds.geometry.dispose();
    this.leds.material.dispose();
    this.leds = undefined;
    this.ledCount = 0;
  }

  ngAfterViewInit() {
    this.createScene();
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.startRenderingLoop();
    // points already known (page opened again)
    if (this.points.length > 0) {
      this.ngOnChanges({ points: { currentValue: this.points, previousValue: [], firstChange: false, isFirstChange: () => false } });
    }
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    this.canvas?.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas?.removeEventListener('pointerup', this.onPointerUp);
    this.colorSubscription?.unsubscribe();
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    if (this.scene) this.disposeLeds();
    this.renderer?.dispose();
  }
}
