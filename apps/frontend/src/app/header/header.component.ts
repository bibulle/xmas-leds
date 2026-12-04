import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { APP_VERSION } from '../version';
import { MatToolbar, MatToolbarRow } from '@angular/material/toolbar';
import { MatIconButton } from '@angular/material/button';
import { MatMenuTrigger, MatMenu } from '@angular/material/menu';
import { MatIcon } from '@angular/material/icon';
import { StatusComponent } from '../status/status.component';

@Component({
    selector: 'xmas-leds-header',
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatToolbar, MatToolbarRow, MatIconButton, MatMenuTrigger, MatIcon, RouterLink, StatusComponent, MatMenu]
})
export class HeaderComponent implements OnInit {
  private _router = inject(Router);


  version = APP_VERSION;
  links: { path?: string; label: string; icon: string; selected: boolean }[] = [];

  ngOnInit(): void {

    // Calculate links
    const newLinks: { path?: string; label: string; icon: string; selected: boolean }[] = [];
    this._router.config.forEach((obj) => {
      if (obj && !obj.redirectTo && obj.data && obj.data['menu'] ) {
        newLinks.push({
          path: obj.path,
          label: obj.data['label'],
          icon: obj.data['icon'],
          selected: false,
        });
      }
    });
    this.links = newLinks;

    this._router.events.subscribe((data) => {
      //console.log(data.constructor.name);
      if (data instanceof NavigationEnd) {
        this.links.forEach((link) => {
          link.selected = '/' + link.path === data.urlAfterRedirects;
        });
      }
    });
  }
}
