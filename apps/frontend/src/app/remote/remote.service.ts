import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiReturn, LedAnimPreview, LedProgram, LedsEffectParams, LedsStatus, Point } from '@xmas-leds/api-interfaces';
import { lastValueFrom, Observable } from 'rxjs';
import { NotificationService } from '../notification/notification.service';

/**
 * Remote control of the tree (#52): every call answers with the new tree status
 */
@Injectable({
  providedIn: 'root',
})
export class RemoteService {
  private httpClient = inject(HttpClient);
  private notificationService = inject(NotificationService);

  getState(): Promise<LedsStatus | undefined> {
    return this.call(this.httpClient.get<ApiReturn>('/api/remote/state'));
  }

  // silent: no capture or no backend file only means no preview
  async getPoints(): Promise<Point[]> {
    try {
      return (await lastValueFrom(this.httpClient.get<ApiReturn>('/api/getPointsJson'))).points ?? [];
    } catch {
      return [];
    }
  }

  // silent: without a program, the library has no « Dans le programme » filter
  async getProgram(): Promise<LedProgram | undefined> {
    try {
      return (await lastValueFrom(this.httpClient.get<ApiReturn>('/api/program'))).program;
    } catch {
      return undefined;
    }
  }

  async getPreview(name: string): Promise<LedAnimPreview | undefined> {
    try {
      return (await lastValueFrom(this.httpClient.get<ApiReturn>(`/api/remote/preview/${encodeURIComponent(name)}`))).preview;
    } catch {
      return undefined;
    }
  }

  playAnim(name: string) {
    return this.post('anim', { name });
  }

  playRandom() {
    return this.post('random', {});
  }

  setEffect(effect: LedsEffectParams) {
    return this.post('effect', effect);
  }

  setBrightness(value: number) {
    return this.post('brightness', { value });
  }

  setMode(mode: 'program' | 'effect') {
    return this.post('mode', { mode });
  }

  setPower(on: boolean) {
    return this.post('power', { on });
  }

  // pause / resume (#96)
  setPaused(paused: boolean): Promise<LedsStatus | undefined> {
    return this.post('pause', { paused });
  }

  // previous / next animation of the program (#96)
  stepProgram(direction: 1 | -1): Promise<LedsStatus | undefined> {
    return this.post('step', { direction });
  }

  private post(route: string, body: object): Promise<LedsStatus | undefined> {
    return this.call(this.httpClient.post<ApiReturn>(`/api/remote/${route}`, body));
  }

  private async call(request: Observable<ApiReturn>): Promise<LedsStatus | undefined> {
    try {
      const data = await lastValueFrom(request);
      return data?.status;
    } catch (error) {
      this.notificationService.launchNotif_ERROR(error);
      return undefined;
    }
  }
}
