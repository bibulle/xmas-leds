import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

export type ThemeChoice = 'dark' | 'light' | 'auto';

export const THEME_KEY = 'xmas-leds.theme';
// color of the browser bar, as --xl-bg
const BAR_COLORS = { dark: '#0b0f14', light: '#f4f5f7' };

/**
 * Theme of the interface (#99): dark, light, or as the system (auto).
 * Kept in the browser. index.html applies it before Angular starts (no flash).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private document = inject(DOCUMENT);
  private media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: light)');
  private _choice: ThemeChoice = readChoice();

  constructor() {
    // auto follows the system when it changes
    this.media?.addEventListener?.('change', () => this.apply());
    this.apply();
  }

  get choice(): ThemeChoice {
    return this._choice;
  }

  // the theme shown, once auto is resolved
  get effective(): 'dark' | 'light' {
    if (this._choice === 'auto') return this.media?.matches ? 'light' : 'dark';
    return this._choice;
  }

  setChoice(choice: ThemeChoice) {
    this._choice = choice;
    try {
      localStorage.setItem(THEME_KEY, choice);
    } catch {
      // private mode: only for this page
    }
    this.apply();
  }

  private apply() {
    const theme = this.effective;
    this.document.documentElement.classList.toggle('xl-light', theme === 'light');
    this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[theme]);
  }
}

function readChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'auto' ? value : 'dark';
  } catch {
    return 'dark';
  }
}
