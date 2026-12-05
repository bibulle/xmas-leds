import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiReturn, LedsEffectParams, LedsStatus } from '@xmas-leds/api-interfaces';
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
