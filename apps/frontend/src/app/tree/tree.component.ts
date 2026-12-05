import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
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

  private cameraX = 100;
  private cameraY = 20;
  private cameraZ = 50;
  private fieldOfView = 1;
  private nearClippingPlane = 1;
  private farClippingPlane = 1000;

  private BACK_COLOR = new THREE.Color(0.043, 0.059, 0.078); // #0B0F14
  private EMPTY_COLOR = this.BACK_COLOR.clone().addScalar(0.14);
  private target = new THREE.Vector3(0, 0, 0);
  private distance = Math.hypot(100, 20, 50);
  private resizeObserver?: ResizeObserver;
  private frame = 0;
  // led size in pixels (of the drawing buffer)
  private offSize = 3 * devicePixelRatio;
  private onSize = 7 * devicePixelRatio;
  private colorSubscription?: Subscription;

  private camera!: THREE.PerspectiveCamera;
  private leds: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>[] = [];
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
      return;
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
      this.leds.forEach((l) => {
        this.scene.remove(l);
        l.geometry.dispose();
        l.material.dispose();
      });
      this.leds = [];

      // Add the points
      this.points.forEach((p) => {
        const geometry = new THREE.BufferGeometry();
        const particle = [p.x, p.y, p.z];
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(particle), 3));

        const material = new THREE.PointsMaterial({
          size: this.offSize,
          sizeAttenuation: false, // in pixels, whatever the unit of the positions
          color: this.EMPTY_COLOR,
          //transparent: true,
          // depthTest: false,
          opacity: 1,
        });

        const led = new THREE.Points(geometry, material);
        this.scene.add(led);
        this.leds.push(led);
      });
    }
  }

  // the points on the scene
  private shownPoints: Point[] = [];

  private samePoints(points: Point[]): boolean {
    return (
      this.leds.length > 0 &&
      points.length === this.shownPoints.length &&
      points.every((p, i) => p.x === this.shownPoints[i].x && p.y === this.shownPoints[i].y && p.z === this.shownPoints[i].z)
    );
  }

  ngOnInit() {
    this.colorSubscription = this.animationService.changingColor.subscribe((l) => {
  
      if (l.index < this.leds.length) {
        if (l.r === 0 && l.g === 0 && l.b === 0) {
          this.leds[l.index].material.size = this.offSize;
          this.leds[l.index].material.color = this.EMPTY_COLOR;
        } else {
          this.leds[l.index].material.size = this.onSize;
          this.leds[l.index].material.color = new THREE.Color(this.BACK_COLOR.r + l.r / 255, this.BACK_COLOR.g + l.g / 255, this.BACK_COLOR.b + l.b / 255);
        }
      }

    });
  }
  ngAfterViewInit() {
    this.createScene();
    this.startRenderingLoop();
    // points already known (page opened again)
    if (this.points.length > 0) {
      this.ngOnChanges({ points: { currentValue: this.points, previousValue: [], firstChange: false, isFirstChange: () => false } });
    }
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    this.colorSubscription?.unsubscribe();
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.renderer?.dispose();
  }
}
