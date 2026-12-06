/* eslint-disable @typescript-eslint/no-explicit-any */
// leds.controller.ts
import { All, Controller, Get, Post, Delete, Query, HttpException, HttpStatus, NotFoundException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import 'multer';
import { LEDS_EFFECTS, LedsEffect, LedsStatus, SERVER_URL_PATTERN, activeSlot, scheduleFromTree } from '@xmas-leds/api-interfaces';

@Controller()
export class LedsController {
  // Pour simuler les états des animations, des LEDs, etc.
  private animations = [
    { type: 'file', name: 'animations/Sparkle_0010.bin', size: '229060' },
    { type: 'file', name: 'animations/Neige.bin', size: '120000' },
    { type: 'file', name: 'animations/Arc-en-ciel.bin', size: '98000' },
    { type: 'file', name: 'animations/Bonbons.bin', size: '150000' },
    { type: 'file', name: 'animations/Neige_qui_tombe_doucement_0003.bin', size: '80000' },
    { type: 'file', name: 'animations/program.csv', size: '214' },
  ];
  private ledStatus: LedsStatus = {
    defined: true,
    up: 772556,
    heapSize: 323424,
    heapFree: 227432,
    heapMin: 223224,
    heapMax: 110580,
    totalBytes: 1441792,
    usedBytes: 249856,
    animOn: true,
    // live mode (firmware #53)
    mode: 'program',
    anim: 'Sparkle_0010',
    file: '',
    effect: 'rainbow',
    color: 'FF0000',
    color2: '000000',
    speed: 50,
    brightness: 255,
    // address of the server, given by the server (#87)
    server: '',
    // about the board (#97)
    rssi: -61,
    ip: '127.0.0.1',
    fw: '1.0.0', // x-release-please-version
    fwBuild: 'Dec  5 2026 18:30:00',
  };
  // the simulated board was switched on 13 minutes ago (restarted by POST /restart)
  private startedAt = Date.now() - 772556;

  // planning (#98): slots as the tree keeps them, applied when the planned state changes (like the firmware)
  private schedule = '';
  private scheduleOn = false;
  private lastPlanned = -2;

  private applySchedule() {
    if (!this.scheduleOn) return;
    const now = new Date();
    const planned = activeSlot(scheduleFromTree(this.schedule), now.getHours() * 60 + now.getMinutes());
    if (planned === this.lastPlanned) return;
    this.lastPlanned = planned;
    if (planned < 0) {
      this.ledStatus.animOn = false;
    } else {
      this.ledStatus.animOn = true;
      this.ledStatus.brightness = Math.round((255 * scheduleFromTree(this.schedule)[planned].brightness) / 100);
    }
  }

  private scheduleFields() {
    const now = new Date();
    return { schedule: this.schedule, scheduleOn: this.scheduleOn, timeOk: true, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` };
  }

  @Post('/schedule')
  handleSetSchedule(@Query('on') on: string, @Query('slots') slots: string) {
    const slot = /^([01]\d|2[0-4])[0-5]\d-([01]\d|2[0-4])[0-5]\d-\d{1,3}$/;
    const items = (slots ?? '').split(';').filter(Boolean);
    if (items.length > 8 || !items.every((i) => slot.test(i))) throw LedsController.badRequest('Bad Request (slots should be HHMM-HHMM-BBB;...)');
    this.schedule = items.join(';');
    this.scheduleOn = on === '1' || on === 'true';
    this.lastPlanned = -2;
    return { ...this.liveState(), ...this.scheduleFields() };
  }

  // a small program played by the simulated tree, each animation lasts ANIM_MS (#96)
  private static readonly ANIM_MS = 6000;
  private program = [
    { name: 'Sparkle_0010', passes: 2 },
    { name: 'Neige', passes: 3 },
    { name: 'Bonbons', passes: 1 },
  ];
  private play = { line: 0, pass: 1, elapsed: 0, lastTick: Date.now() };
  private paused = false;

  // the time goes on while an animation plays (not when paused, switched off or on an effect)
  private advance() {
    const s = this.ledStatus;
    const now = Date.now();
    if (s.animOn && !this.paused && s.mode !== 'effect') this.play.elapsed += now - this.play.lastTick;
    this.play.lastTick = now;
    while (this.play.elapsed >= LedsController.ANIM_MS) {
      this.play.elapsed -= LedsController.ANIM_MS;
      if (s.mode === 'program' && ++this.play.pass > this.program[this.play.line].passes) {
        this.play.line = (this.play.line + 1) % this.program.length;
        this.play.pass = 1;
      }
    }
    if (s.mode === 'program') s.anim = this.program[this.play.line].name;
  }

  private restartPlay(line = this.play.line) {
    this.play = { line, pass: 1, elapsed: 0, lastTick: Date.now() };
    this.paused = false;
  }

  private liveState() {
    this.advance();
    this.applySchedule();
    const s = this.ledStatus;
    return {
      mode: s.mode,
      on: s.animOn,
      anim: s.mode === 'effect' ? '' : s.anim,
      file: s.mode === 'file' ? s.file : '',
      effect: s.effect,
      color: s.color,
      color2: s.color2,
      speed: s.speed,
      brightness: s.brightness,
      server: s.server,
      paused: this.paused,
      ...(s.mode !== 'effect' ? { progress: Math.round((100 * this.play.elapsed) / LedsController.ANIM_MS) } : {}),
      ...(s.mode === 'program' ? { pass: this.play.pass, passes: this.program[this.play.line].passes } : {}),
    };
  }

  private static badRequest(message: string): HttpException {
    return new HttpException({ error: { code: 400, message } }, HttpStatus.BAD_REQUEST);
  }

  // Route /list pour lister les fichiers d'animations
  @Get('/list')
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  handleFileList(@Query('dir') dir: string): any[] {
    return this.animations;
  }

  // Route /strip/clear pour effacer la bande de LEDs
  @Get('/strip/clear')
  handleStripClear(): string {
    return ;
  }

  // Route /strip/set pour configurer une couleur spécifique
  @Get('/strip/set')
  handleStripSet(): string {
    return ;
  }

  // Route /strip/change pour changer l'état de la bande de LEDs
  // (the API sends a POST, like the ESP32 which accepts any method)
  @All('/strip/change')
  handleStripChange(): string {
    return 'OK';
  }

  // Route /getStatus pour obtenir l'état actuel de la bande de LEDs
  @Get('/getStatus')
  handleGetStatus() {
    // a WiFi signal that moves a little, like a real one
    const rssi = -58 - Math.round(Math.random() * 6);
    return { ...this.ledStatus, ...this.liveState(), ...this.scheduleFields(), up: Date.now() - this.startedAt, rssi };
  }

  // restart of the board (#97): the uptime starts again
  @Post('/restart')
  handleRestart() {
    this.startedAt = Date.now();
    return { restart: true };
  }

  // Live mode routes (same answers as the firmware)
  @Get('/mode')
  handleGetMode() {
    return this.liveState();
  }

  @Post('/mode')
  handleSetMode(@Query('m') m: string, @Query('name') name: string) {
    if (m !== 'program' && m !== 'file' && m !== 'effect') {
      throw LedsController.badRequest('Bad Request (m should be program, file or effect)');
    }
    if (m === 'file') {
      if (!name) {
        throw LedsController.badRequest('Bad Request (name needed for m=file)');
      }
      const base = name.replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
      if (!this.animations.some((a) => a.name === `animations/${base}.bin`)) {
        throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
      }
      this.ledStatus.file = base;
      this.ledStatus.anim = base;
    }
    this.advance();
    this.ledStatus.mode = m;
    this.ledStatus.animOn = true;
    if (m === 'file') this.restartPlay();
    this.paused = false;
    return this.liveState();
  }

  @Post('/effect')
  handleSetEffect(@Query('name') name: string, @Query('color') color: string, @Query('color2') color2: string, @Query('speed') speed: string) {
    const isColor = (c: string) => /^#?[0-9a-fA-F]{6}$/.test(c);
    if (name !== undefined && !LEDS_EFFECTS.includes(name as LedsEffect)) throw LedsController.badRequest('Bad Request (unknown effect)');
    if (color !== undefined && !isColor(color)) throw LedsController.badRequest('Bad Request (color should be RRGGBB)');
    if (color2 !== undefined && !isColor(color2)) throw LedsController.badRequest('Bad Request (color2 should be RRGGBB)');
    if (speed !== undefined && !(+speed >= 1 && +speed <= 100)) throw LedsController.badRequest('Bad Request (speed should be 1-100)');
    if (name !== undefined) this.ledStatus.effect = name as LedsEffect;
    if (color !== undefined) this.ledStatus.color = color.replace('#', '').toUpperCase();
    if (color2 !== undefined) this.ledStatus.color2 = color2.replace('#', '').toUpperCase();
    if (speed !== undefined) this.ledStatus.speed = +speed;
    this.advance();
    this.ledStatus.mode = 'effect';
    this.ledStatus.animOn = true;
    this.paused = false;
    return this.liveState();
  }

  // pause (#96): ?on=1|0, toggle without parameter
  @Post('/anim/pause')
  handlePause(@Query('on') on: string) {
    if (!this.ledStatus.animOn) throw new HttpException({ error: { code: 409, message: 'Conflict (the tree is switched off)' } }, HttpStatus.CONFLICT);
    this.advance();
    this.paused = on === undefined ? !this.paused : on === '1' || on === 'true';
    return this.liveState();
  }

  // previous / next animation of the program (#96)
  @Post('/anim/next')
  handleNext() {
    return this.step(1);
  }
  @Post('/anim/prev')
  handlePrev() {
    return this.step(-1);
  }
  private step(direction: number) {
    if (this.ledStatus.mode !== 'program') throw new HttpException({ error: { code: 409, message: 'Conflict (only in the program mode)' } }, HttpStatus.CONFLICT);
    this.ledStatus.animOn = true;
    const n = this.program.length;
    this.restartPlay(direction > 0 ? (this.play.line + 1) % n : Math.max(0, this.play.line - 1));
    return this.liveState();
  }

  @Post('/server')
  handleSetServer(@Query('url') url: string) {
    if (url === undefined || (url !== '' && !SERVER_URL_PATTERN.test(url))) throw LedsController.badRequest('Bad Request (url should be http(s)://host[:port])');
    this.ledStatus.server = url;
    return { server: url };
  }

  @Post('/brightness')
  handleSetBrightness(@Query('v') v: string) {
    if (v === undefined || !/^\d+$/.test(v) || +v > 255) throw LedsController.badRequest('Bad Request (v should be 0-255)');
    this.ledStatus.brightness = +v;
    return this.liveState();
  }

  // Route /anim/stop pour arrêter une animation
  @Get('/anim/stop')
  handleAnimStop(): string {
    this.advance();
    this.ledStatus.animOn = false;
    this.paused = false;
    return ;
  }

  // Route /anim/start pour démarrer une animation
  @Get('/anim/start')
  handleAnimStart(): string {
    this.advance();
    this.ledStatus.animOn = true;
    this.paused = false;
    return ;
  }

  // Route /upload pour télécharger un fichier d'animation (POST)
  // the file is listed afterwards, like on the tree;
  // SIM_UPLOAD_FAIL=<regexp>: the matching files fail like a full flash (to test the errors, #35)
  @Post('/upload')
  @UseInterceptors(FileInterceptor('file'))
  handleFileUpload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      return { success: { code: 200, message: 'File saved' } };
    }
    const name = 'animations/' + file.originalname.replace(/^\/+/, '');
    const fail = process.env['SIM_UPLOAD_FAIL'];
    if (fail && new RegExp(fail).test(file.originalname)) {
      throw new HttpException({ error: { code: 500, message: 'not enough space on the tree (1234 bytes free)' } }, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    this.animations = [...this.animations.filter((a) => a.name !== name), { type: 'file', name, size: String(file.size) }];
    return { success: { code: 200, message: 'File saved' } };
  }

  // Route /anim pour supprimer un fichier d'animation (DELETE ?name=xxx)
  @Delete('/anim')
  handleFileDelete(@Query('name') name: string) {
    const base = (name || '').replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    const before = this.animations.length;
    this.animations = this.animations.filter((a) => a.name !== `animations/${base}.bin` && a.name !== `animations/${base}.csv`);
    if (this.animations.length === before) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    return { success: { code: 200, message: 'File Deleted' } };
  }

  // Route /anim/all pour supprimer tous les fichiers d'animation (DELETE)
  @Delete('/anim/all')
  handleDeleteAllFiles(): string {
    this.animations = [];
    return 'All animation files deleted';
  }

  // Route /anim/exec pour exécuter une animation spécifique (?name=xxx)
  @Get('/anim/exec')
  handleExecAnim(@Query('name') name: string) {
    if (!name) {
      throw new HttpException({ error: { code: 400, message: 'BAD ARGS' } }, HttpStatus.BAD_REQUEST);
    }
    const base = name.replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    if (!this.animations.some((a) => a.name === `animations/${base}.bin`)) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    this.ledStatus.animOn = true;
    this.ledStatus.mode = 'program';
    this.ledStatus.anim = base;
    return { success: { code: 200, message: `Started ${base}` } };
  }

  // Route /anim/rename pour renommer un fichier d'animation (?name1=xxx&name2=yyy)
  @Get('/anim/rename')
  handleRenameAnim(@Query('name1') name1: string, @Query('name2') name2: string) {
    if (!name1 || !name2) {
      throw new HttpException({ error: { code: 400, message: 'BAD ARGS' } }, HttpStatus.BAD_REQUEST);
    }
    const norm = (n: string) => n.replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    const anim = this.animations.find((a) => a.name === `animations/${norm(name1)}.bin`);
    if (!anim) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    anim.name = `animations/${norm(name2)}.bin`;
    return { success: { code: 200, message: 'Renamed' } };
  }
}

// Ajoute ceci dans le contrôleur, en dessous des autres routes
@Controller('*')
export class FallbackController {
  handleUnknownRoute() {
    throw new NotFoundException('File not found');
  }
}
