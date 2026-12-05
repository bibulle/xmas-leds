import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Point, ApiReturn } from '@xmas-leds/api-interfaces';
import { NotificationService } from '../notification/notification.service';

@Injectable({
  providedIn: 'root',
})
export class PointsService {
  private httpClient = inject(HttpClient);
  private notificationService = inject(NotificationService);


  sendPointsToBackend(points: Point[], useBaseFile?: boolean): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const body = { points: points, useBaseFile: useBaseFile };
      this.httpClient
        .post<ApiReturn>(`/api/savePoints`, body, {
          headers: new HttpHeaders({
            Accept: 'application/json',
            'Content-Type': 'application/json',
          }),
        })
        .subscribe({
          next: (data) => {
            if (data && data.ok) {
              resolve(data.ok);
            } else {
              console.error(data);
              this.notificationService.launchNotif_ERROR('Impossible d\'enregistrer les positions des LED');
              reject('Impossible d\'enregistrer les positions des LED');
            }
          },
          error: (error) => {
            this.notificationService.launchNotif_ERROR(error);
            reject(error);
          },
        });
    });
  }

  getPointsFromBackend(): Promise<Point[]> {
    return new Promise<Point[]>((resolve, reject) => {
      this.httpClient
      .get<ApiReturn>(`/api/getPointsJson`)
      .subscribe({
        next: (data) => {
          if (data && data.points) {
            resolve(data.points);
          } else {
            console.error(data);
            this.notificationService.launchNotif_ERROR('Impossible de lire les positions des LED');
            reject('Impossible de lire les positions des LED');
          }
        },
        error: (error) => {
          this.notificationService.launchNotif_ERROR(error);
          reject(error);
        },
      });
    });
  }
}
