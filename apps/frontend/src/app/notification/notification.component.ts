import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Notif, NotifLevel } from '@xmas-leds/api-interfaces';
import { NotificationService } from './notification.service';

@Component({
  selector: 'xmas-leds-notification',
  templateUrl: './notification.component.html',
  styleUrls: ['./notification.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class NotificationComponent implements OnInit {
  private notificationService = inject(NotificationService);

  notifs: Notif[] = [];

  ngOnInit() {
    this.notificationService.notificationObservable().subscribe((notif) => {
      this.notifs = [...this.notifs, notif];
      // errors stay longer: they are the ones to read
      setTimeout(() => this.close(notif), notif.level === NotifLevel.ERROR ? 10000 : 5000);
    });
  }

  kind(notif: Notif): string {
    switch (notif.level) {
      case NotifLevel.ERROR:
        return 'error';
      case NotifLevel.WARN:
        return 'warn';
      default:
        return 'ok';
    }
  }

  close(notif: Notif) {
    this.notifs = this.notifs.filter((n) => n.id !== notif.id);
  }
}
