import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Notif } from '@xmas-leds/api-interfaces';
import { NotificationService } from './notification.service';

@Component({
    selector: 'xmas-leds-notification',
    templateUrl: './notification.component.html',
    styleUrls: ['./notification.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager
})
export class NotificationComponent implements OnInit {
  private notificationService = inject(NotificationService);

  notifs: Notif[] = [];

  ngOnInit() {
    this.notificationService.notificationObservable().subscribe((notif) => {
      this.notifs.push(notif);
      setTimeout(() => {
        this.notifs = this.notifs.filter((n) => n.id !== notif.id);
      }, 5000);
    });
  }
}
