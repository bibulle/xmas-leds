import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { APP_VERSION } from '../version';
import { StatusComponent } from '../status/status.component';

interface NavLink {
  path: string;
  label: string;
  short: string;
  icon: string;
}

// Main navigation (#87): sidebar on a large screen, top bar + bottom tab bar on a phone
@Component({
  selector: 'xmas-leds-nav',
  templateUrl: './nav.component.html',
  styleUrl: './nav.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, StatusComponent],
})
export class NavComponent {
  version = APP_VERSION;
  links: NavLink[] = inject(Router)
    .config.filter((r) => r.path && !r.redirectTo && r.data?.['menu'])
    .map((r) => ({
      path: '/' + r.path,
      label: r.data?.['label'],
      short: r.data?.['short'] ?? r.data?.['label'],
      icon: r.data?.['icon'],
    }));
}
