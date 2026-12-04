import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideRouter, withEnabledBlockingInitialNavigation } from '@angular/router';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // The app relies on zone.js change detection (state is mutated in place)
    provideZoneChangeDetection(),
    provideHttpClient(withXhr()),
    provideRouter(appRoutes, withEnabledBlockingInitialNavigation()),
  ],
};
