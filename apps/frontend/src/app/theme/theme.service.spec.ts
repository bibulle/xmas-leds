import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let systemLight = false;
  const listeners: (() => void)[] = [];

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('xl-light');
    systemLight = false;
    listeners.length = 0;
    window.matchMedia = ((query: string) => ({
      get matches() {
        return systemLight;
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
    })) as unknown as typeof window.matchMedia;
    document.head.innerHTML = '<meta name="theme-color" content="#0b0f14" />';
  });

  const create = () => TestBed.runInInjectionContext(() => new ThemeService());
  const isLight = () => document.documentElement.classList.contains('xl-light');

  it('is dark by default', () => {
    const service = create();
    expect(service.choice).toBe('dark');
    expect(isLight()).toBe(false);
  });

  it('keeps the choice in the browser', () => {
    create().setChoice('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(isLight()).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f4f5f7');
    expect(create().choice).toBe('light');
  });

  it('follows the system in auto', () => {
    const service = create();
    service.setChoice('auto');
    expect(isLight()).toBe(false);
    systemLight = true;
    listeners.forEach((fn) => fn());
    expect(service.effective).toBe('light');
    expect(isLight()).toBe(true);
  });
});
