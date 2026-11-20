import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.body.classList.remove('dark-theme');
    TestBed.configureTestingModule({});
  });

  it('persists and applies the appearance without reload', () => {
    const theme = TestBed.inject(ThemeService);

    theme.update('appearance', 'dark');

    expect(theme.state().appearance).toBe('dark');
    // Tagus theme contract: dark mode is the body class, not an html class.
    expect(document.body.classList.contains('dark-theme')).toBe(true);
    expect(JSON.parse(localStorage.getItem('ui.theme') ?? '{}')).toEqual({ appearance: 'dark' });

    theme.toggleAppearance();

    expect(theme.state().appearance).toBe('light');
    expect(document.body.classList.contains('dark-theme')).toBe(false);
  });

  it('restores only the appearance from storage and drops retired customizer keys', () => {
    localStorage.setItem(
      'ui.theme',
      JSON.stringify({ appearance: 'dark', sidebarHidden: true, cardBorder: true }),
    );

    const theme = TestBed.inject(ThemeService);

    expect(theme.state()).toEqual({ appearance: 'dark' });
    expect(document.body.classList.contains('dark-theme')).toBe(true);
    expect(JSON.parse(localStorage.getItem('ui.theme') ?? '{}')).toEqual({ appearance: 'dark' });
  });
});
