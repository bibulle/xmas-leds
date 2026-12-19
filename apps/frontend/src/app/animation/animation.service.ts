import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiReturn, Color, DEFAULT_SEND_POWER, ImageAnimation, Led, LedAnimation, LedProgram, Line, ProgramSend } from '@xmas-leds/api-interfaces';
import { lastValueFrom, map, Subject } from 'rxjs';
import { ConfigService } from '../config.service';
import { LedsService } from '../leds/leds.service';
import { NotificationService } from '../notification/notification.service';
import { LedAnimationVertical } from './led-animation-vertical';
import { LedAnimationSparkle } from './led-animation-sparkle';
import { LedAnimationImage } from './led-animation-image';
import { LedAnimationSnow } from './led-animation-snow';
import { LedAnimationFire } from './led-animation-fire';

// playback of an animation on the 3D tree (Studio player)
export interface VisuProgress {
  playing: boolean;
  index: number; // current line
  total: number; // number of lines
  elapsedMs: number;
  totalMs: number;
}

@Injectable({
  providedIn: 'root',
})
export class AnimationService {
  private ledsService = inject(LedsService);
  private httpClient = inject(HttpClient);
  private configService = inject(ConfigService);
  private notificationService = inject(NotificationService);


  changingColor: Subject<Led> = new Subject();
  animationsListNeedRefresh: Subject<boolean> = new Subject();
  visuProgress: Subject<VisuProgress> = new Subject();
  // a new playback (or a stop) ends the previous one
  private visuRun = 0;

  // stops with the 3D playback started just before (stopVisu or another playback)
  async mimicToTree(lines: Line[]) {
    let start = Date.now();
    const run = this.visuRun;

    let index = 0;
    for await (const l of lines) {
      if (run !== this.visuRun) return;
      await this.ledsService.changeSomeLeds(l.leds);

      const millis = Date.now() - start;
      console.log(`${index} done  ${millis} ${millis / (l.leds.length == 0 ? 1 : l.leds.length)}`);
      start = Date.now();
      index++;
    }
  }

  async visuFromBackend(anim: LedAnimation) {
    return new Promise<string>((resolve, reject) => {
      // create body with only useful attribut

      this.httpClient.get<ApiReturn>(`/api/anim/${encodeURIComponent(anim.titre)}`, {}).subscribe({
        next: async (data) => {
          // console.log(data);
          if (data && data.anim) {
            await this.visuByLine(data.anim.lines);
            resolve('done');
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR(`Impossible de lire l'animation sur le serveur`);
            reject('Cannot get anim from backend');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }

  async loadImageAnimations(): Promise<ImageAnimation[] | undefined> {
    const animations = lastValueFrom(
      this.httpClient.get<ApiReturn>(`/api/anim/images`, {}).pipe(
        map((data) => {
          return data?.images;
        })
      )
    );
    return animations;
  }

  async generateImageWithColors(imageName: string, colors: Color[]): Promise<ImageAnimation | undefined> {
    console.log('generateImageWithColors', imageName, colors);
    const animation = await lastValueFrom(
      this.httpClient
        .post<ApiReturn>(`/api/anim/images/generate`, { imageName, colors })
        .pipe(
          map((data) => {
            console.log('generateImageWithColors response', data);
            return data?.images?.[0];
          })
        )
    );
    return animation;
  }

  // start: the line to start from (the leds first get the colors the previous lines gave them)
  async visuByLine(lines: Line[], divisor = 1, start = 0): Promise<void> {
    const run = ++this.visuRun;
    const totalMs = lines.reduce((t, l) => t + l.duration, 0);
    let elapsedMs = 0;
    if (start > 0) {
      // each line only holds the leds that change: replay the colors up to the start
      const state = new Map<number, Led>();
      lines.slice(0, start).forEach((line) => {
        elapsedMs += line.duration;
        line.leds.forEach((l) => state.set(l.index, l));
      });
      state.forEach((l) => this.changingColor.next({ index: l.index, r: l.r / divisor, g: l.g / divisor, b: l.b / divisor }));
    }
    return new Promise<void>((resolve) => {
      this.visuByLineIndex(lines, start, divisor, resolve, run, elapsedMs, totalMs);
    });
  }

  stopVisu() {
    this.visuRun++;
    this.visuProgress.next({ playing: false, index: 0, total: 0, elapsedMs: 0, totalMs: 0 });
  }

  private visuByLineIndex(lines: Line[], index: number, divisor: number, resolve: (value: void | PromiseLike<void>) => void, run: number, elapsedMs: number, totalMs: number): void {
    if (run !== this.visuRun) {
      // stopped, or replaced by another playback
      resolve();
      return;
    }
    if (index >= lines.length) {
      this.visuProgress.next({ playing: false, index, total: lines.length, elapsedMs: totalMs, totalMs });
      resolve();
      return;
    }
    const line = lines[index];
    this.visuProgress.next({ playing: true, index, total: lines.length, elapsedMs, totalMs });
    line.leds.forEach((l) => {
      this.changingColor.next({ index: l.index, r: l.r / divisor, g: l.g / divisor, b: l.b / divisor });
    });
    setTimeout(() => {
      this.visuByLineIndex(lines, index + 1, divisor, resolve, run, elapsedMs + line.duration, totalMs);
    }, line.duration);
  }

  // name: the name chosen by the user (cleaned by the server, a version number is added if it is taken)
  saveFileToBackend(anim: LedAnimation, name?: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      // create body with only useful attribut
      const options = anim.options.map((o) => {
        return { name: o.name, valueN: o.valueN, valueS: o.valueS, valueI: o.valueI };
      });
      const body = JSON.stringify({ anim: { titre: name?.trim() || anim.titre, type: anim.type, lines: anim.lines, options: options } });
      // console.log(body);

      this.httpClient
        .post<ApiReturn>(`/api/anim/save`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            if (data && data.ok) {
              this.notificationService.launchNotif_OK(data.name ? `Enregistrée sous ${data.name}` : data.ok);
              this.animationsListNeedRefresh.next(true);
              resolve(data.name ?? data.ok);
            } else {
              this.notificationService.launchNotif_ERROR('Impossible d\'enregistrer le fichier');
              console.error(data);
              reject('Impossible d\'enregistrer le fichier');
            }
          },
          error: (error) => {
            this.notificationService.launchNotif_ERROR(error);
            reject(error);
          },
        });
    });
  }

  // quiet: no notification and no refresh of the lists (the page changed the program itself)
  saveProgramToBackend(program: LedProgram, quiet = false): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      // create body with only useful attribut
      // const options = anim.options.map(o => {
      //   return {name:o.name, valueN: o.valueN, valueS: o.valueS}
      // })
      const body = JSON.stringify({ program: program });

      this.httpClient
        .post<ApiReturn>(`/api/program/save`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            if (data && data.ok) {
              if (!quiet) {
                this.notificationService.launchNotif_OK(data.ok);
                this.animationsListNeedRefresh.next(true);
              }
              resolve(data.ok);
            } else {
              this.notificationService.launchNotif_ERROR('Impossible d\'enregistrer le programme');
              console.error(data);
              reject('Impossible d\'enregistrer le fichier');
            }
          },
          error: (error) => {
            this.notificationService.launchNotif_ERROR(error);
            reject(error);
          },
        });
    });
  }

  // power: power of the leds on the tree, in % (the colors are divided by 100 / power)
  sendProgramToTree(program: LedProgram, power = DEFAULT_SEND_POWER): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const body = JSON.stringify({ program: program, power: power });

      this.httpClient
        .post<ApiReturn>(`/api/program/sendToTree`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            if (data && data.ok) {
              this.notificationService.launchNotif_OK(data.ok);
              this.animationsListNeedRefresh.next(true);
              resolve(data.ok);
            } else {
              this.notificationService.launchNotif_ERROR('Impossible d\'envoyer les fichiers');
              console.error(data);
              reject('Impossible d\'envoyer les fichiers');
            }
          },
          error: (error) => {
            this.notificationService.launchNotif_ERROR(error);
            reject(error);
          },
        });
    });
  }

  getProgramFromBackend(): Promise<LedProgram> {
    return this.getProgramState().then((state) => state.program);
  }

  // the program and what was sent to the tree the last time
  getProgramState(): Promise<{ program: LedProgram; lastSend?: ProgramSend }> {
    return new Promise<{ program: LedProgram; lastSend?: ProgramSend }>((resolve, reject) => {
      this.httpClient.get<ApiReturn>('/api/program').subscribe({
        next: (data) => {
          // console.log(data);
          if (data && data.program) {
            resolve({ program: data.program, lastSend: data.lastSend });
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR('Impossible de lire le programme');
            reject('Impossible de lire le programme');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }

  deleteFileFromBackend(anim: LedAnimation): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      // create body with only useful attribut

      this.httpClient.delete<ApiReturn>(`/api/anim/${encodeURIComponent(anim.titre)}`, {}).subscribe({
        next: (data) => {
          if (data && data.ok) {
            this.notificationService.launchNotif_OK(data.ok);
            this.animationsListNeedRefresh.next(true);
            resolve(data.ok);
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR(`Impossible de supprimer le fichier`);
            reject('Cannot delete file');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }

  getAnimationsList(): Promise<string[]> {
    return new Promise<string[]>((resolve, reject) => {
      this.httpClient.get<ApiReturn>('/api/anim').subscribe({
        next: (data) => {
          // console.log(data);
          if (data && data.animations) {
            resolve(data.animations);
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR('Impossible de lire les animations');
            reject('Impossible de lire les animations');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }

  getAnimationFromBackend(title: string): Promise<LedAnimation> {
    return new Promise<LedAnimation>((resolve, reject) => {
      // create body with only useful attribut

      this.httpClient.get<ApiReturn>(`/api/anim/${encodeURIComponent(title)}`, {}).subscribe({
        next: async (data) => {
          // console.log(data);
          if (data && data.anim) {
            let newAnim = data.anim;
            // the generator is given by the server (it is in the file, the name can be anything)
            if (data.anim.type === 'Vertical') {
              newAnim = new LedAnimationVertical(data.anim.titre, this);
            } else if (data.anim.type === 'Sparkle') {
              newAnim = new LedAnimationSparkle(data.anim.titre, this);
            } else if (data.anim.type === 'Image') {
              newAnim = new LedAnimationImage(data.anim.titre, this);
            } else if (data.anim.type === 'Snow') {
              newAnim = new LedAnimationSnow(data.anim.titre, this);
            } else if (data.anim.type === 'Fire') {
              newAnim = new LedAnimationFire(data.anim.titre, this);
            }
            newAnim.lines = data.anim.lines;
            newAnim.options.forEach((o) => {
              o.valueN = data.anim?.options.find((v) => v.name === o.name)?.valueN;
              o.valueS = data.anim?.options.find((v) => v.name === o.name)?.valueS;
              o.valueI = data.anim?.options.find((v) => v.name === o.name)?.valueI;
            });
            if (newAnim.initOptions) newAnim.initOptions();

            resolve(newAnim);
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR(`Impossible de lire l'animation sur le serveur`);
            reject('Cannot get anim from backend');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }

  // the generators first (new animation), then the saved animations by name
  sortAnimations(animations: LedAnimation[]) {
    animations.sort((a, b) => {
      if (a.existOnBackend !== b.existOnBackend) {
        return a.existOnBackend ? 1 : -1;
      }
      return a.titre.localeCompare(b.titre);
    });
  }

  // rename a saved animation (on the server, in the program and on the tree)
  renameAnimation(from: string, to: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      this.httpClient.post<ApiReturn>(`/api/anim/rename`, { from, to }).subscribe({
        next: (data) => {
          if (data?.warning) {
            this.notificationService.launchNotif_WARN(data.warning);
          } else {
            this.notificationService.launchNotif_OK(`Renommée en ${data.name}`);
          }
          this.animationsListNeedRefresh.next(true);
          resolve(data.name ?? to);
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }
}
