import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { from, mergeMap } from 'rxjs';
import { ConfigService } from './config.service';
import { HeaderComponent } from './header/header.component';
import { NotificationComponent } from './notification/notification.component';

@Component({
    selector: 'xmas-leds-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [HeaderComponent, RouterOutlet, NotificationComponent]
})
export class AppComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private configService = inject(ConfigService);


  ngOnInit() {
    this.route.queryParams
      .pipe(
        mergeMap((params) => {
          return from(
            Object.keys(params).map((p) => {
              return { key: p, value: params[p] };
            })
          );
        })
      )
      .subscribe((p) => {
        this.configService.manage(p.key, p.value);
      });
  }
}
