import { HttpService } from '@nestjs/axios';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Led, LedSchedule, LedsEffectParams, LedsMode, LedsStatus, SERVER_URL_PATTERN, scheduleError, scheduleFromTree, scheduleToTree } from '@xmas-leds/api-interfaces';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom, map } from 'rxjs';

// import FormData = require('form-data');

@Injectable()
export class LedsService {
  readonly logger = new Logger(LedsService.name);

  // private readonly LEDS_IP = '192.168.0.129:86';
  //private readonly LEDS_IP = '192.168.0.129:85';
  // private readonly LEDS_IP = 'localhost:85';

  constructor(private httpService: HttpService, private _configService: ConfigService) {
    try {
      const url = existsSync(this.serverUrlFile) ? readFileSync(this.serverUrlFile).toString().trim() : '';
      if (SERVER_URL_PATTERN.test(url)) this.serverUrl = url;
    } catch {
      // unknown
    }
    try {
      const schedule = existsSync(this.scheduleFile) ? JSON.parse(readFileSync(this.scheduleFile).toString()) : undefined;
      if (schedule && !scheduleError(schedule)) this.schedule = schedule;
    } catch {
      // unknown
    }
  }

  // ====================================
  // Planning of the tree (#98): kept in data/schedule.json, followed by the tree itself
  // ====================================
  private readonly scheduleFile = 'data/schedule.json';
  schedule: LedSchedule | undefined;

  saveSchedule(schedule: LedSchedule) {
    this.schedule = { enabled: schedule.enabled, slots: schedule.slots.map((s) => ({ start: s.start, end: s.end, brightness: s.brightness })) };
    mkdirSync('data', { recursive: true });
    writeFileSync(this.scheduleFile, JSON.stringify(this.schedule, null, 2));
  }

  // the tree does not have the saved planning (new tree, NVS erased...)
  scheduleDiffers(status: LedsStatus): boolean {
    if (!this.schedule || status.schedule === undefined) return false;
    return status.schedule !== scheduleToTree(this.schedule) || status.scheduleOn !== this.schedule.enabled;
  }

  // the brightness of a slot was changed by hand on the tree (remote slider): the tree keeps it
  // in its planning, the saved planning takes it (instead of giving the old one back to the tree).
  // Not while a planning saved here has not reached the tree yet: that one wins.
  private schedulePending = false;

  adoptTreeSchedule(status: LedsStatus): boolean {
    if (!this.schedule || this.schedulePending || status.schedule === undefined || status.scheduleOn !== this.schedule.enabled) return false;
    const fromTree = scheduleFromTree(status.schedule);
    const same = fromTree.length === this.schedule.slots.length && fromTree.every((s, i) => s.start === this.schedule.slots[i].start && s.end === this.schedule.slots[i].end);
    const schedule = { enabled: this.schedule.enabled, slots: fromTree };
    if (!same || scheduleError(schedule)) return false;
    this.saveSchedule(schedule);
    return true;
  }

  async sendScheduleToTree(): Promise<void> {
    if (!this.schedule) return;
    this.schedulePending = true;
    await this.liveCall('/schedule', { on: this.schedule.enabled ? 1 : 0, slots: scheduleToTree(this.schedule) }, 'Le firmware du sapin est trop ancien pour le planning');
    this.schedulePending = false;
  }

  // ====================================
  // Address of the web interface, given to the tree: its page links to the full remote (#87)
  // (sent by the browser, which knows it; kept in data/server-url.txt)
  // ====================================
  private readonly serverUrlFile = 'data/server-url.txt';
  serverUrl = '';

  setServerUrl(url: string) {
    if (url === this.serverUrl) return;
    this.serverUrl = url;
    try {
      mkdirSync('data', { recursive: true });
      writeFileSync(this.serverUrlFile, url);
    } catch (error) {
      this.logger.warn(`Cannot save the server address: ${error}`);
    }
  }

  async sendServerUrlToTree(): Promise<void> {
    await this.liveCall('/server', { url: this.serverUrl });
  }

  // ====================================
  // Robustness (#35)
  // ====================================
  // number of transfers in progress (sending a program): the status check pauses meanwhile,
  // the ESP32 web server handles one request at a time
  private transfers = 0;

  get transferring(): boolean {
    return this.transfers > 0;
  }

  async duringTransfer<T>(action: () => Promise<T>): Promise<T> {
    this.transfers++;
    try {
      return await action();
    } finally {
      this.transfers--;
    }
  }

  // retries a request when the tree did not answer (timeout, WiFi asleep, connection reset);
  // an answer from the tree (even an error) is final
  async withRetry<T>(label: string, action: () => Promise<T>, attempts = 3): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await action();
      } catch (error) {
        if (error?.response || error instanceof HttpException || attempt >= attempts) {
          throw error;
        }
        this.logger.warn(`${label}: no answer from the tree (${error?.message ?? error}), retry ${attempt}/${attempts - 1}`);
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }

  // readable message for an error of a request to the tree
  static treeErrorMessage(error): string {
    const data = error?.response?.data;
    const espMessage = data?.error?.message ?? (typeof data === 'string' && data.length < 200 ? data : undefined);
    if (espMessage) {
      return espMessage;
    }
    if (error?.response?.status) {
      return `HTTP ${error.response.status}`;
    }
    if (error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message ?? '')) {
      return 'the tree does not answer (timeout)';
    }
    return error?.message ?? String(error);
  }

  async getStatus(): Promise<LedsStatus> {
    const url = `http://${this._configService.get('LEDS_IP')}/getStatus`;
    return await lastValueFrom(
      this.httpService.get<LedsStatus>(url, { timeout: 4000 }).pipe(
        map((response) => {
          response.data.animOn = !!response.data.animOn;
          return response.data;
        })
      )
    );
  }

  // leds set one by one (calibration: hundreds of requests in a row, #101):
  // a lost request is sent again, and the status check waits meanwhile
  private lastDirectControl = 0;

  get directControl(): boolean {
    return Date.now() - this.lastDirectControl < LedsService.DIRECT_CONTROL_MS;
  }
  static readonly DIRECT_CONTROL_MS = 5000;

  async clearStrip(): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/strip/clear`;
    this.lastDirectControl = Date.now();
    try {
      return await this.withRetry('clear', () => lastValueFrom(this.httpService.get<LedsStatus>(url, { timeout: 4000 }).pipe(map(() => 'Led off'))));
    } finally {
      this.lastDirectControl = Date.now();
    }
  }

  async changeStrip(leds: Led[]): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/strip/change`;

    let body = `leds=`;
    if (typeof leds === 'string') {
      body += leds;
    } else {
      leds.forEach((l, index) => {
        body += `${index == 0 ? '' : ', '}${l.index} ${l.r} ${l.g} ${l.b}`;
      });
    }
    this.lastDirectControl = Date.now();
    try {
      return await this.withRetry('change', () => lastValueFrom(this.httpService.post<string>(url, body, { timeout: 4000 }).pipe(map(() => 'Led changed'))));
    } finally {
      this.lastDirectControl = Date.now();
    }
  }

  async renameAnim(path1: string, path2: string): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/anim/rename?name1=${encodeURIComponent(path1)}&name2=${encodeURIComponent(path2)}`;
    return await lastValueFrom(
      this.httpService.get<string>(url, { timeout: 4000 }).pipe(
        map(() => {
          return 'anim renamed';
        })
      )
    );
  }

  async uploadToStrip(name: string, path: string, binary: boolean): Promise<string> {
    if (!existsSync(path)) {
      throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
    }
    //this.logger.log(path);

    //--------------------------------------------

    const boundary = '----Boundary' + Math.random().toString(16).slice(2);

    // Construction de l'entête multipart
    const header =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${name}.${binary ? 'bin' : 'csv'}"\r\n` +
      `Content-Type: ${binary ? 'application/octet-stream' : 'text/csv'}\r\n\r\n`;
    const footer = `\r\n--${boundary}--\r\n`;

    // Si le fichier est binaire, convertissez le contenu en Buffer, sinon construisez un Buffer à partir de la chaîne
    let payload: Buffer;
    if (binary) {
      const fileContent: Buffer = readFileSync(path, null);
      payload = Buffer.concat([Buffer.from(header, 'utf-8'), fileContent as Buffer, Buffer.from(footer, 'utf-8')]);
    } else {
      const fileContent: string = readFileSync(path, 'utf-8');
      payload = Buffer.from(header + fileContent + footer, 'utf-8');
    }
    
    const options = {
      method: 'POST',
      url: `http://${this._configService.get('LEDS_IP')}/upload`,
      headers: {
        Accept: '*/*',
        'User-Agent': 'Thunder Client (https://www.thunderclient.com)',
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Keep-Alive': 'timeout=10 , max=1000',
      },
      data: payload,
      timeout: 120000,
    };

    return await this.withRetry(`upload ${name}`, () =>
      lastValueFrom(
        this.httpService.request(options).pipe(
          map(() => {
            return 'File saved';
          })
        )
      )
    );

    //--------------------------------------------
    // const formdata = new FormData();
    // formdata.append('file', createReadStream('/Users/m341772/Developer/xmas-leds/data/animations/Vertical.csv'));

    // const bodyContent = formdata;

    // const reqOptions = {
    //   url: 'http://192.168.1.31/upload',
    //   method: 'POST',
    //   headers: headersList,
    //   data: bodyContent,
    // };

    // this.httpService.request(reqOptions).subscribe({
    //   next: (response) => {
    //     console.log(response);
    //   },
    //   error: (error) => {
    //     console.error(error);
    //   },
    // });

    //--------------------------------------------
    // const file = readFileSync(fileName);
    // console.log(file.toString());

    // const formData = new FormData();
    // formData.append('file', new Blob([file.toString()], { type: "text/xml"}));
    // // formData.append("file", Buffer.from([file.toString()], { type: "text/csv"}), { filename: fileName });

    // console.log(formData);

    // const request_config = {
    //   headers: {
    //     'Content-Type': 'multipart/form-data',
    //   },
    //   data: formData,
    // };

    // this.httpService.post<string>(`http://${this._configService.get('LEDS_IP')}/upload`, request_config).subscribe({
    //   next: () => {
    //     resolve('File saved to Strip');
    //   },
    //   error: (error) => {
    //     console.error(error);
    //     this.logger.error(`${error.message} : ${error.response?.data} (${error.request.path})`);
    //     reject(new HttpException(`Le sapin ne répond pas (${error})`, HttpStatus.INTERNAL_SERVER_ERROR));
    //   },
    // });
  }

  async deleteFromStrip(name: string): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/anim?name=${encodeURIComponent(name)}`;
    return await this.withRetry(`delete ${name}`, () =>
      lastValueFrom(
        this.httpService.delete<string>(url, { timeout: 4000 }).pipe(
          map(() => {
            return 'Anim deleted';
          })
        )
      )
    );
  }

  async deleteFromStripAll(): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/anim/all`;
    return await lastValueFrom(
      this.httpService.delete<string>(url, { timeout: 4000 }).pipe(
        map(() => {
          return 'All anims deleted';
        })
      )
    );
  }

  async execOnStrip(name: string): Promise<string> {
    const url = `http://${this._configService.get('LEDS_IP')}/anim/exec?name=${encodeURIComponent(name)}`;
    return await lastValueFrom(
      this.httpService.get<string>(url, { timeout: 4000 }).pipe(
        map(() => {
          return 'Anim executed';
        })
      )
    );
  }

  async getAnimsFromStrip(): Promise<{ animations: string[]; files: AnimationFile[] }> {
    try {
      const response = await this.withRetry('list', () =>
        lastValueFrom(this.httpService.get<AnimationFile[]>(`http://${this._configService.get('LEDS_IP')}/list?dir=/animations`, { timeout: 4000 }))
      );
      // Animations are stored as .bin on the tree (program.csv is the program, not an animation)
      const anims = [
        ...new Set(
          response.data
            .filter((af) => af.type !== 'dir')
            .map((af) => af.name.replace(/^\/?animations\//, ''))
            .filter((name) => /[.](bin|csv)$/.test(name) && name !== 'program.csv')
            .map((name) => name.replace(/[.](bin|csv)$/, ''))
        ),
      ];
      return { animations: anims, files: response.data };
    } catch (error) {
      this.logger.error(`${error.message} : ${error.response?.data} (${error.request?.path})`);
      throw new HttpException(`Le sapin ne répond pas (${LedsService.treeErrorMessage(error)})`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  stopAnims(): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      this.httpService.get<string>(`http://${this._configService.get('LEDS_IP')}/anim/stop`, { timeout: 4000 }).subscribe({
        next: () => {
          resolve('Animations stopped');
        },
        error: (error) => {
          this.logger.error(`${error.message} : ${error.response?.data} (${error.request.path})`);
          reject(new HttpException(`Le sapin ne répond pas (${error})`, HttpStatus.INTERNAL_SERVER_ERROR));
        },
      });
    });
  }
  // ====================================
  // Live mode (firmware #53)
  // ====================================
  async setMode(mode: LedsMode, name?: string): Promise<void> {
    await this.liveCall('/mode', { m: mode, ...(name ? { name } : {}) });
  }

  async setEffect(effect: LedsEffectParams): Promise<void> {
    const params: Record<string, string | number> = {};
    if (effect.name) params['name'] = effect.name;
    if (effect.color) params['color'] = effect.color;
    if (effect.color2) params['color2'] = effect.color2;
    if (effect.speed) params['speed'] = effect.speed;
    await this.liveCall('/effect', params);
  }

  async setBrightness(value: number): Promise<void> {
    await this.liveCall('/brightness', { v: value });
  }

  // restart of the board (#97)
  async restartTree(): Promise<void> {
    try {
      await this.liveCall('/restart', {});
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.NOT_IMPLEMENTED) {
        throw new HttpException('Le firmware du sapin est trop ancien pour redémarrer à distance', HttpStatus.NOT_IMPLEMENTED);
      }
      throw error;
    }
  }

  // pause / resume (#96)
  async setPaused(paused: boolean): Promise<void> {
    await this.liveCall('/anim/pause', { on: paused ? 1 : 0 }, 'Le firmware du sapin est trop ancien pour la pause', 'Le sapin est éteint : rien à mettre en pause');
  }

  // previous / next animation of the program (#96)
  async stepProgram(direction: 1 | -1): Promise<void> {
    await this.liveCall(direction > 0 ? '/anim/next' : '/anim/prev', {}, 'Le firmware du sapin est trop ancien pour passer à l\'animation suivante du programme', 'Seulement quand le sapin suit le programme');
  }

  // POST to the tree, the ESP32 errors ({"error":{"code":404,"message":"FileNotFound"}}) are kept
  // tooOld: message when the firmware does not know the route, conflict: message for a 409 answer
  private async liveCall(path: string, params: Record<string, string | number>, tooOld = 'Le firmware du sapin est trop ancien (pas de mode direct)', conflict?: string): Promise<void> {
    const url = `http://${this._configService.get('LEDS_IP')}${path}`;
    try {
      await lastValueFrom(this.httpService.post(url, null, { params, timeout: 4000 }));
    } catch (error) {
      const espError = error?.response?.data?.error;
      if (conflict && error?.response?.status === 409) {
        throw new HttpException(conflict, HttpStatus.CONFLICT);
      }
      if (espError?.message) {
        throw new HttpException(espError.message, error.response.status || HttpStatus.BAD_REQUEST);
      }
      if (error?.response?.status === 404) {
        throw new HttpException(tooOld, HttpStatus.NOT_IMPLEMENTED);
      }
      this.logger.error(`${error.message} (${path})`);
      throw new HttpException(`Le sapin ne répond pas (${error.message})`, HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  startAnims(): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      this.httpService.get<string>(`http://${this._configService.get('LEDS_IP')}/anim/start`, { timeout: 4000 }).subscribe({
        next: () => {
          resolve('Animations started');
        },
        error: (error) => {
          this.logger.error(`${error.message} : ${error.response?.data} (${error.request.path})`);
          reject(new HttpException(`Le sapin ne répond pas (${error})`, HttpStatus.INTERNAL_SERVER_ERROR));
        },
      });
    });
  }
}

interface AnimationFile {
  type: string;
  name: string;
  size: string;
}
