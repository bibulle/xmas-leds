/* eslint-disable @typescript-eslint/no-explicit-any */
import { LedSchedule } from './schedule';
import { LedEvent } from './events';
import { Image } from 'image-js';

/**
 * API content
 */
export class ApiReturn {
  ok?: string;
  points?: Point[];
  status?: LedsStatus;
  animations?: string[];
  anim?: LedAnimation;
  images?: ImageAnimation[];
  program?: LedProgram;
  // the last time the program was sent to the tree
  lastSend?: ProgramSend;
  preview?: LedAnimPreview;
  // name given by the server to a saved or renamed animation
  name?: string;
  // the action is done but something went wrong on the side (e.g. the tree did not answer)
  warning?: string;
  // planning saved on the server (#98)
  schedule?: LedSchedule;
  // journal of the tree (#100)
  events?: LedEvent[];
  // id_token?: string;
  // version?: Version;
  // user?: UserAPI;
  // users?: UserAPI[];
  // books?: Book[];
  // tags?: Tag[];
  // series?: Series[];
  // authors?: Author[];
  // book?: Book;
  // refreshToken?: string;
  // newPassword?: string;
  // status?: Status;
}

export class Advancement {
  status = Status.WAITING;
  angle: number;
  led?: number;

  constructor(status = Status.WAITING, angle = 0, led: number | undefined = undefined) {
    this.status = status;
    this.angle = angle;
    this.led = led;
  }
}

export enum Status {
  WAITING,
  GETTING_LED,
  CALCULATING,
  WAIT_FOR_SAVE,
  SAVING,
}

export class MyRoi {
  roi: any;
  img!: Image;
  maxLight = 0;
  maxSurface = 0;
  x: number;
  y: number;

  constructor(roi: any, img: Image, maxLight: number, maxSurface: number) {
    this.roi = roi;
    this.img = img;
    this.maxLight = maxLight;
    this.maxSurface = maxSurface;
    this.x = roi.meanX;
    this.y = roi.meanY;
  }
}

export class Config {
  loadCaptureFromDisk = false;
  dontUseLed = false;
  waitBetweenLeds = false;
  ledCount = 200;
  dontSaveCsvToBackend = false;
  useBaseFile = false;
}

export class Point {
  x: number;
  y: number;
  z: number;
  constructor(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

export class Led {
  index = 0;
  r = 0;
  g = 0;
  b = 0;
}
export class Color {
  r: number;
  g: number;
  b: number;

  constructor(r = Math.floor(Math.random() * 256), g = Math.floor(Math.random() * 256), b = Math.floor(Math.random() * 256)) {
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
    this.r = clamp(r);
    this.g = clamp(g);
    this.b = clamp(b);
  }
  static merge(c1: Color, c2: Color) {
    return Color.interpolate(c1, c2, 0.5);
  }

  static interpolate(c1: Color, c2: Color, t: number): Color {
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
    return new Color(
      clamp(c1.r + (c2.r - c1.r) * t),
      clamp(c1.g + (c2.g - c1.g) * t),
      clamp(c1.b + (c2.b - c1.b) * t)
    );
  }

  static toString(c: Color): string {
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
    // return `#${c.r.toString(16).padStart(2, '0')}${c.g.toString(16).padStart(2, '0')}${c.b.toString(16).padStart(2, '0')}`;
  }
  static fromString(s: string): Color {
    const re1 = /^rgb[(] *([0-9]+) *, *([0-9]+) *, *([0-9]+) *[)]$/i;
    const re2 = /^#([A-F0-9][A-F0-9])([A-F0-9][A-F0-9])([A-F0-9][A-F0-9])$/i;
    const match1 = s.match(re1);
    const match2 = s.match(re2);
    if (match1?.length === 4) {
      return new Color(+match1[1], +match1[2], +match1[3]);
    } else if (match2?.length === 4) {
      return new Color(parseInt(match2[1], 16), parseInt(match2[2], 16), parseInt(match2[3], 16));
    }

    console.log(`Unknown color format '${s}'`);
    return new Color(0, 0, 0);
  }
}
export class Line {
  duration = 0;
  leds: Led[] = [];
}

export class LedsStatus {
  defined = true;
  up?: number;
  heapSize?: number;
  heapFree?: number;
  heapMin?: number;
  heapMax?: number;
  totalBytes?: number;
  usedBytes?: number;
  animOn? = true;
  // live mode (firmware #53), absent with an older firmware
  mode?: LedsMode;
  on?: boolean;
  anim?: string; // animation being played (program or file mode)
  file?: string; // animation played in loop (file mode)
  effect?: LedsEffect;
  color?: string; // RRGGBB
  color2?: string; // RRGGBB
  speed?: number; // 1-100
  brightness?: number; // 0-255
  server?: string; // address of the server known by the tree (its page links to the full remote), absent with an older firmware
  // about the board (#97), absent with an older firmware
  rssi?: number; // WiFi signal, dBm
  ip?: string;
  fw?: string; // firmware version
  fwBuild?: string; // date of the firmware build, as given by the compiler: "Dec  5 2026 18:30:00"
  // pause and progress (#96), absent with an older firmware
  paused?: boolean; // the leds keep the current image
  progress?: number; // 0-100 in the current animation (program and file modes)
  pass?: number; // play of the current program line (1..passes), program mode
  passes?: number; // plays asked by the current program line
  // planning (#98), absent with an older firmware
  schedule?: string; // slots known by the tree: "0700-0900-102;1700-2200-255"
  scheduleOn?: boolean; // the tree follows them
  timeOk?: boolean; // the clock of the tree is set (NTP)
  time?: string; // time of the tree, "HH:MM"
}

// address of the web interface given to the tree: http(s)://host[:port][/path]
export const SERVER_URL_PATTERN = /^https?:\/\/[A-Za-z0-9.:/_-]{1,110}$/;

export type LedsMode = 'program' | 'file' | 'effect';
export const LEDS_EFFECTS = ['solid', 'breathing', 'twinkle', 'rainbow', 'chase'] as const;
export type LedsEffect = (typeof LEDS_EFFECTS)[number];

// Light preview of an animation for the remote: the whole strip every frameMs,
// each frame is the base64 of the RGB bytes of the leds (normalized brightness)
export interface LedAnimPreview {
  frameMs: number;
  leds: number;
  frames: string[];
  durationMs?: number; // length of the whole animation (the preview stops at 8 s)
}

export interface LedsEffectParams {
  name?: LedsEffect;
  color?: string; // RRGGBB
  color2?: string; // RRGGBB
  speed?: number; // 1-100
}

export class savedAnimation {}

// Animation names
// The generators of the editor: their name is the default name of a new animation
// (saved as <Type>_0001, <Type>_0002...), a saved animation can not take one of these names
export const ANIM_TYPES = ['Vertical', 'Sparkle', 'Image', 'Snow', 'Fire'];
export const ANIM_NAME_MAX = 40;

// A name usable everywhere: in a file name, in program.csv ("<name> <count>", so no space)
// and on the tree (LittleFS). Spaces become "_" (shown as spaces in the interface).
export function cleanAnimName(name: string): string {
  return (name ?? '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, ANIM_NAME_MAX);
}

export interface LedAnimation {
  titre: string;
  // generator (one of ANIM_TYPES), undefined for an uploaded animation
  type?: string;
  existOnBackend: boolean;
  existOnTree: boolean;
  lines: Line[];

  options: LedAnimOption[];
  // optionsSummary?: {name:string, valueN:number, valueS:string}[];

  calculate?(points: Point[]): void;
  calculateInternal?(points: Point[]): void;
  initOptions?(): void;
  optionsChanged?(): boolean;
  mimicToTree?(): void;
  saveFileToBackend?(name?: string): void;
  deleteFileFromBackend?(): void;
  visuFromBackend?(): void;
  // pushToTree?(): void;
  // deleteFromTree?(): void;
  // execOnTree?(): void;
}

export class ImageAnimationColor {
  name = '';
  color: Color = new Color(0, 0, 0);

  constructor(name: string, color: Color) {
    this.name = name;
    this.color = color;
  }
}

export class ImageAnimation {
  name = '';
  frames: Color[][][] = [];
  defaultColors: ImageAnimationColor[] = [];
}

export abstract class LedAnimOption {
  name = 'foo';
  abstract type: LedAnimOptionType;
  valueN?: number;
  valueS?: string;
  valueI?: ImageAnimation;

  min?: number;
  max?: number;
  unit?: string;
}

export class LedAnimOptionNum extends LedAnimOption {
  type = LedAnimOptionType.NUMBER;
  override valueN = 0;

  constructor(name: string, defaultValue: number, min: number, max: number, unit: string) {
    super();
    this.valueN = defaultValue;
    this.name = name;
    this.min = min;
    this.max = max;
    this.unit = unit;
  }
}

export class LedAnimOptionColor extends LedAnimOption {
  type = LedAnimOptionType.COLOR;
  override valueS = '';

  constructor(name: string, defaultColor: Color) {
    super();
    this.name = name;
    this.valueS = Color.toString(defaultColor);
  }
}

export class LedAnimOptionImage extends LedAnimOption {
  type = LedAnimOptionType.IMAGE;
  override valueS = '';

  constructor(name: string, defaultImage?: ImageAnimation) {
    super();
    this.name = name;

    this.valueI = defaultImage;
  }
}

export class LedAnimOptionEmpty extends LedAnimOption {
  type = LedAnimOptionType.EMPTY;

  constructor() {
    super();
    // this.name = name;
  }
}

export class LedProgram {
  repeat: { [id: string]: number } = {};
  anims: string[] = [];
}

// power of the leds when the program is sent (the colors are divided by 100 / power)
export const DEFAULT_SEND_POWER = 15;

export interface ProgramSendStep {
  label: string;
  time: string; // ISO date
  ok: boolean;
}

// what was sent to the tree the last time (data/last-send.json)
export interface ProgramSend {
  date: string; // ISO date
  ok: boolean;
  power: number; // %
  // animations played (repeat > 0), in the order of the program
  anims: string[];
  repeat: { [id: string]: number };
  // date of the file of each animation sent (ms)
  mtimes: { [id: string]: number };
  steps: ProgramSendStep[];
  usedBytes?: number;
  totalBytes?: number;
  // computed when read: animations changed (or deleted) on the server since
  modified?: string[];
}

export class Notif {
  level: NotifLevel = NotifLevel.OK;
  msg = '';
  id: number;

  constructor(level: NotifLevel, msg: string) {
    this.level = level;
    this.msg = msg;
    this.id = Math.random();
  }
}

export enum NotifLevel {
  OK,
  WARN,
  ERROR,
}
export enum LedAnimOptionType {
  NUMBER,
  COLOR,
  EMPTY,
  IMAGE,
}
