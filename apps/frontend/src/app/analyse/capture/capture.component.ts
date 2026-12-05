import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { WebcamImage, WebcamInitError, WebcamModule } from 'ngx-webcam';
import { Observable } from 'rxjs';
import { ConfigService } from '../../config.service';
import { NotificationService } from '../../notification/notification.service';
import { CaptureService } from './capture.service';

@Component({
    selector: 'xmas-leds-capture',
    templateUrl: './capture.component.html',
    styleUrls: ['./capture.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [WebcamModule]
})
export class CaptureComponent {
  private captureService = inject(CaptureService);
  private configService = inject(ConfigService);
  private notificationService = inject(NotificationService);

  // the browser gives the camera only to a secure page (https, or http://localhost)
  readonly secure = typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
  readonly origin = typeof location !== 'undefined' ? location.origin : '';
  showWebcam = this.secure;

  public videoOptions: MediaTrackConstraints = {
    width: { ideal: 1024 },
    height: { ideal: 576 },
  };
  public errors: WebcamInitError[] = [];

  public async handleImage(webcamImage: WebcamImage): Promise<void> {
    this.captureService.handleImage(webcamImage);
  }
  public handleInitError(error: WebcamInitError): void {
    console.error(error);
    this.errors.push(error);
    this.notificationService.launchNotif_ERROR(this.errorMessage);
  }

  // the last camera error, in words
  get errorMessage(): string {
    const error = this.errors[this.errors.length - 1];
    switch (error?.mediaStreamError?.name) {
      case 'NotAllowedError':
        return "Accès à la caméra refusé : autorise-le dans les réglages du site (icône à gauche de l'adresse), puis recharge la page";
      case 'NotFoundError':
      case 'OverconstrainedError':
        return 'Aucune caméra trouvée sur cet appareil';
      case 'NotReadableError':
        return 'La caméra est déjà utilisée par une autre application';
      default:
        return `Caméra indisponible (${error?.message ?? 'erreur inconnue'})`;
    }
  }

  public get triggerObservable(): Observable<void> {
    return this.captureService.captureImageObservable();
  }
}
