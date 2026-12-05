import { Route } from '@angular/router';
import { AnalyzeComponent } from './analyse/analyse.component';
import { NotFoundComponent } from './not-found/not-found.component';
import { VisuComponent } from './visu/visu.component';
import { ProgComponent } from './prog/prog.component';
import { AdminComponent } from './admin/admin.component';
import { RemoteComponent } from './remote/remote.component';

// data.icon: name of an icon of NavComponent, data.short: label of the mobile tab bar
export const appRoutes: Route[] = [
  { path: '', redirectTo: '/remote', pathMatch: 'full' },
  { path: 'remote', component: RemoteComponent, title: 'Télécommande · Xmas-leds', data: { label: 'Télécommande', short: 'Commande', icon: 'remote', menu: true } },
  { path: 'studio', component: VisuComponent, title: 'Studio · Xmas-leds', data: { label: 'Studio', short: 'Studio', icon: 'studio', menu: true } },
  { path: 'prog', component: ProgComponent, title: 'Programme · Xmas-leds', data: { label: 'Programme', short: 'Programme', icon: 'program', menu: true } },
  { path: 'calibration', component: AnalyzeComponent, title: 'Calibration · Xmas-leds', data: { label: 'Calibration', short: 'Calibration', icon: 'calibration', menu: true } },
  { path: 'reglages', component: AdminComponent, title: 'Réglages · Xmas-leds', data: { label: 'Réglages', short: 'Réglages', icon: 'settings', menu: true } },
  // former addresses (bookmarks, home screen)
  { path: 'calc', redirectTo: '/studio' },
  { path: 'analyze', redirectTo: '/calibration' },
  { path: 'admin', redirectTo: '/reglages' },
  // Show the 404 page for any routes that don't exist.
  { path: '**', component: NotFoundComponent, title: 'Page introuvable · Xmas-leds', data: { label: 'route.not-found', menu: false } },
];
