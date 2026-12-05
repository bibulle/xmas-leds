import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiReturn, Color, ImageAnimation, Led, LedAnimation, LedProgram, Line } from '@xmas-leds/api-interfaces';
import { lastValueFrom, map, Subject } from 'rxjs';
import { ConfigService } from '../config.service';
import { LedsService } from '../leds/leds.service';
import { NotificationService } from '../notification/notification.service';
import { LedAnimationVertical } from './led-animation-vertical';
import { LedAnimationSparkle } from './led-animation-sparkle';
import { LedAnimationImage } from './led-animation-image';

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

  async mimicToTree(lines: Line[]) {
    let start = Date.now();

    let index = 0;
    for await (const l of lines) {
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

  async visuByLine(lines: Line[], divisor = 1): Promise<void> {
    console.log(`visuByLine : ./${lines.length}`);
    return new Promise<void>((resolve) => {
      this.visuByLineIndex(lines, 0, divisor, resolve);
    });
  }
  visuByLineIndex(lines: Line[], index: number, divisor: number, resolve: (value: void | PromiseLike<void>) => void): void {
    if (index >= lines.length) {
      console.log(`visuByLineIndex : ${index}/${lines.length} resolve`);
      resolve();
    } else {
      const line = lines[index];
      line.leds.forEach((l) => {
        this.changingColor.next({ index: l.index, r: l.r/divisor, g: l.g/divisor, b: l.b/divisor });
      });
      setTimeout(() => {
        index += 1;
        this.visuByLineIndex(lines, index, divisor, resolve);
      }, line.duration);
    }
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

  saveProgramToBackend(program: LedProgram): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      // create body with only useful attribut
      // const options = anim.options.map(o => {
      //   return {name:o.name, valueN: o.valueN, valueS: o.valueS}
      // })
      const body = JSON.stringify({ program: program });
      console.log(body);

      this.httpClient
        .post<ApiReturn>(`/api/program/save`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            console.log('------------');
            console.log(data);
            if (data && data.ok) {
              this.notificationService.launchNotif_OK(data.ok);
              this.animationsListNeedRefresh.next(true);
              resolve(data.ok);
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

  sendProgramToTree(program: LedProgram, divisor = 1): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const body = JSON.stringify({ program: program, divisor: divisor });

      this.httpClient
        .post<ApiReturn>(`/api/program/sendToTree`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            console.log(data);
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
    return new Promise<LedProgram>((resolve, reject) => {
      this.httpClient.get<ApiReturn>('/api/program').subscribe({
        next: (data) => {
          // console.log(data);
          if (data && data.program) {
            resolve(data.program);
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
