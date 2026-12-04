import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiReturn } from '@xmas-leds/api-interfaces';
import { WebcamImage } from 'ngx-webcam';
import { Observable, Subject } from 'rxjs';
import { ConfigService } from '../../config.service';

@Injectable({
  providedIn: 'root',
})
export class CaptureService {
  private httpClient = inject(HttpClient);
  private configService = inject(ConfigService);



  // webcam snapshot trigger
  private captureImageTrigger: Subject<void> = new Subject<void>();
  // image received
  private image: WebcamImage | undefined;

  /**
   * Capture an image (and return it's URL or base64)
   * @param angle
   * @param index
   */
  captureImage(angle: number, index: number): Promise<string> {
    return new Promise((resolve, reject) => {

      if (this.configService.isLoadCaptureFromDiskEnabled()) {
        return resolve(`/api/image/loadCapture/${angle}/${index}`); 
      }

      // never reuse a previous snapshot
      this.image = undefined;
      // the webcam answers synchronously (if it is displayed)
      this.captureImageTrigger.next();

      const image = this.image as WebcamImage | undefined;
      if (image) {
        this.sendImageToBackend(angle, index, image).catch((error) => console.error('Cannot save capture', error));
        return resolve(image.imageAsDataUrl);
      }
      reject('Cannot capture image (is the webcam on?)');
    });
  }

  handleImage(webcamImage: WebcamImage) {
      this.image = webcamImage;
  }
  captureImageObservable(): Observable<void> {
    return this.captureImageTrigger.asObservable();
  }

  sendImageToBackend(angle: number, index: number, image: WebcamImage): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const body = JSON.stringify({ image: image.imageAsBase64 });
    this.httpClient
    .post<ApiReturn>(`/api/image/saveCapture/${angle}/${index}`, body, {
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
          reject('Cannot update rating');
        }
      },
      error: (error) => {
        reject(error);
      },
    });
  });

}
}
