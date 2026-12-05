import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { SERVER_URL_PATTERN } from '@xmas-leds/api-interfaces';
import { from, mergeMap } from 'rxjs';
import { ConfigService } from './config.service';
import { NavComponent } from './nav/nav.component';
import { NotificationComponent } from './notification/notification.component';
import { ThemeService } from './theme/theme.service';

@Component({
    selector: 'xmas-leds-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NavComponent, RouterOutlet, NotificationComponent]
})
export class AppComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private configService = inject(ConfigService);
  private http = inject(HttpClient);
  // theme of the interface (#99): follows the system in auto
  readonly themeService = inject(ThemeService);

  ngOnInit() {
    this.giveAddressToTree();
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

  // the page of the tree links to the full remote: it needs the address of this interface,
  // as a phone on the same network would use it (not "localhost")
  private giveAddressToTree() {
    const url = window.location.origin;
    if (/\/\/(localhost|127\.|\[::1\])/.test(url) || !SERVER_URL_PATTERN.test(url)) return;
    this.http.post('/api/remote/server', { url }).subscribe({ error: () => undefined });
  }
}
