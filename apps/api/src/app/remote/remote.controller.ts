import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiReturn, LEDS_EFFECTS, LedAnimPreview, LedSchedule, LedsEffect, LedsEffectParams, SERVER_URL_PATTERN, scheduleError } from '@xmas-leds/api-interfaces';
import { existsSync, readFileSync, statSync } from 'fs';
import { buildAnimPreview } from './anim-preview';
import { LedsService } from '../leds/leds.service';
import { StatusGateway } from '../status/status.gateway';

/**
 * Remote control of the tree (#52): change what it plays right now.
 * Every route answers with the new tree status ({ status }), also pushed to every client by the websocket.
 */
@Controller('remote')
export class RemoteController {
  readonly logger = new Logger(RemoteController.name);

  private previews = new Map<string, { mtimeMs: number; preview: LedAnimPreview }>();

  constructor(private ledsService: LedsService, private statusGateway: StatusGateway, private configService: ConfigService) {}

  @Get('state')
  async getState(): Promise<ApiReturn> {
    return this.status();
  }

  // light preview of an animation (from the backend CSV, the tree only has the .bin)
  @Get('preview/:name')
  async getPreview(@Param('name') name: string): Promise<ApiReturn> {
    if (!name || !/^[\w\- .()]+$/.test(name) || name.includes('..')) {
      throw new HttpException('Bad request (name)', HttpStatus.BAD_REQUEST);
    }
    const file = `data/animations/${name}.csv`;
    if (!existsSync(file)) {
      throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
    }
    const mtimeMs = statSync(file).mtimeMs;
    let cached = this.previews.get(name);
    if (!cached || cached.mtimeMs !== mtimeMs) {
      cached = { mtimeMs, preview: buildAnimPreview(readFileSync(file, 'utf-8')) };
      this.previews.set(name, cached);
    }
    return { preview: cached.preview };
  }

  // play one animation in loop
  @Post('anim')
  async playAnim(@Body('name') name: string): Promise<ApiReturn> {
    this.checkTree();
    if (!name || typeof name !== 'string') {
      throw new HttpException('Bad request (name)', HttpStatus.BAD_REQUEST);
    }
    await this.ledsService.setMode('file', name);
    return this.status();
  }

  // play one animation at random (another one than the current one if possible)
  @Post('random')
  async playRandom(): Promise<ApiReturn> {
    this.checkTree();
    const { animations } = await this.ledsService.getAnimsFromStrip();
    if (animations.length === 0) {
      throw new HttpException('Aucune animation sur le sapin', HttpStatus.NOT_FOUND);
    }
    const current = (await this.ledsService.getStatus()).file;
    const choices = animations.length > 1 ? animations.filter((a) => a !== current) : animations;
    const name = choices[Math.floor(Math.random() * choices.length)];
    await this.ledsService.setMode('file', name);
    return this.status();
  }

  // effect computed on the tree (every parameter is optional)
  @Post('effect')
  async setEffect(@Body() body: LedsEffectParams): Promise<ApiReturn> {
    this.checkTree();
    const effect: LedsEffectParams = {};
    if (body?.name !== undefined) {
      if (!LEDS_EFFECTS.includes(body.name as LedsEffect)) {
        throw new HttpException(`Bad request (effect should be ${LEDS_EFFECTS.join(', ')})`, HttpStatus.BAD_REQUEST);
      }
      effect.name = body.name;
    }
    if (body?.color !== undefined) effect.color = this.color(body.color, 'color');
    if (body?.color2 !== undefined) effect.color2 = this.color(body.color2, 'color2');
    if (body?.speed !== undefined) effect.speed = this.integer(body.speed, 1, 100, 'speed');
    await this.ledsService.setEffect(effect);
    return this.status();
  }

  @Post('brightness')
  async setBrightness(@Body('value') value: number): Promise<ApiReturn> {
    this.checkTree();
    await this.ledsService.setBrightness(this.integer(value, 0, 255, 'value'));
    return this.status();
  }

  // back to the program, or to the last effect
  @Post('mode')
  async setMode(@Body('mode') mode: string): Promise<ApiReturn> {
    this.checkTree();
    if (mode !== 'program' && mode !== 'effect') {
      throw new HttpException('Bad request (mode should be program or effect)', HttpStatus.BAD_REQUEST);
    }
    await this.ledsService.setMode(mode);
    return this.status();
  }

  @Post('power')
  async setPower(@Body('on') on: boolean): Promise<ApiReturn> {
    this.checkTree();
    if (typeof on !== 'boolean') {
      throw new HttpException('Bad request (on should be true or false)', HttpStatus.BAD_REQUEST);
    }
    await (on ? this.ledsService.startAnims() : this.ledsService.stopAnims());
    return this.status();
  }

  // freeze the current image, or play again (#96)
  @Post('pause')
  async setPaused(@Body('paused') paused: boolean): Promise<ApiReturn> {
    this.checkTree();
    if (typeof paused !== 'boolean') {
      throw new HttpException('Bad request (paused should be true or false)', HttpStatus.BAD_REQUEST);
    }
    await this.ledsService.setPaused(paused);
    return this.status();
  }

  // previous / next animation of the program (#96)
  @Post('step')
  async step(@Body('direction') direction: number): Promise<ApiReturn> {
    this.checkTree();
    if (direction !== 1 && direction !== -1) {
      throw new HttpException('Bad request (direction should be 1 or -1)', HttpStatus.BAD_REQUEST);
    }
    await this.ledsService.stepProgram(direction);
    return this.status();
  }

  // planning of the tree (#98): the saved one (the tree may not have it yet)
  @Get('schedule')
  getSchedule(): { schedule: LedSchedule } {
    return { schedule: this.ledsService.schedule ?? { enabled: false, slots: [] } };
  }

  // save the planning and give it to the tree
  @Post('schedule')
  async setSchedule(@Body() schedule: LedSchedule): Promise<ApiReturn> {
    this.checkTree();
    const error = scheduleError(schedule);
    if (error) {
      throw new HttpException(error, HttpStatus.BAD_REQUEST);
    }
    this.ledsService.saveSchedule(schedule);
    // saved even when the tree does not answer: it gets it once it answers again (status check)
    try {
      await this.ledsService.sendScheduleToTree();
    } catch (e) {
      return { ...(await this.status().catch(() => ({}))), warning: `Planning enregistré, mais pas encore sur le sapin : ${e?.message ?? e}` };
    }
    return this.status();
  }

  // the address of the web interface, as the browser sees it: the page of the tree links to it (#87)
  // (the status check gives it to the tree when it does not have it)
  @Post('server')
  setServerUrl(@Body('url') url: string): ApiReturn {
    if (typeof url !== 'string' || !SERVER_URL_PATTERN.test(url)) {
      throw new HttpException('Bad request (url should be http(s)://host[:port])', HttpStatus.BAD_REQUEST);
    }
    this.ledsService.setServerUrl(url);
    return { ok: 'OK' };
  }

  // ------------------------------------------------------------------
  private checkTree() {
    if (!this.configService.get('LEDS_IP')) {
      throw new HttpException('Aucun sapin configuré (LEDS_IP)', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  private async status(): Promise<ApiReturn> {
    if (!this.configService.get('LEDS_IP')) {
      return { status: { defined: false } };
    }
    const status = await this.ledsService.getStatus();
    status.defined = true;
    this.statusGateway.sendStatus(status);
    return { status };
  }

  private color(value: unknown, field: string): string {
    if (typeof value !== 'string' || !/^#?[0-9a-fA-F]{6}$/.test(value)) {
      throw new HttpException(`Bad request (${field} should be RRGGBB)`, HttpStatus.BAD_REQUEST);
    }
    return value.replace('#', '').toUpperCase();
  }

  private integer(value: unknown, min: number, max: number, field: string): number {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new HttpException(`Bad request (${field} should be ${min}-${max})`, HttpStatus.BAD_REQUEST);
    }
    return n;
  }
}
