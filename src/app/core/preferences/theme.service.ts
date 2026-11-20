import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import { PreferenceStorage } from './preference.storage';

export type Appearance = 'light' | 'dark';

export interface ThemePreferences {
  appearance: Appearance;
}

/**
 * The dashboard has one look; the only user preference is light/dark
 * appearance, applied as Tagus's `dark-theme` class on <body> (`rtl-enabled`
 * lives there too, owned by I18nService). Persisted under `ui.theme`; only the
 * `appearance` field is read back, so keys left by the retired theme
 * customizer are ignored and dropped on the next write.
 */
const DEFAULTS: ThemePreferences = {
  appearance: 'light',
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferences = inject(PreferenceStorage);
  private readonly document = inject(DOCUMENT);
  private readonly stateSignal = signal<ThemePreferences>({
    appearance: this.storedAppearance() ?? this.initialAppearance(),
  });

  readonly state = this.stateSignal.asReadonly();

  constructor() {
    this.apply(this.stateSignal());
  }

  update<K extends keyof ThemePreferences>(key: K, value: ThemePreferences[K]): void {
    const next = { ...this.stateSignal(), [key]: value };
    this.stateSignal.set(next);
    this.apply(next);
  }

  toggleAppearance(): void {
    this.update('appearance', this.stateSignal().appearance === 'dark' ? 'light' : 'dark');
  }

  private storedAppearance(): Appearance | null {
    const stored = this.preferences.read<Partial<ThemePreferences> | null>('theme', null);
    const appearance = stored?.appearance;

    return appearance === 'light' || appearance === 'dark' ? appearance : null;
  }

  private initialAppearance(): Appearance {
    if (typeof matchMedia === 'undefined') {
      return DEFAULTS.appearance;
    }

    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private apply(state: ThemePreferences): void {
    this.preferences.write('theme', state);
    this.document.body.classList.toggle('dark-theme', state.appearance === 'dark');
  }
}
