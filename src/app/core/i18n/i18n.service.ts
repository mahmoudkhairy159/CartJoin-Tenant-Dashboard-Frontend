import { Directionality } from '@angular/cdk/bidi';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';

import { PAGE_RELOADER } from '@core/platform/page-reloader';
import { PreferenceStorage } from '@core/preferences/preference.storage';

export type AppLanguage = 'en' | 'ar';
export type AppDirection = 'ltr' | 'rtl';

export const APP_LANGUAGES: readonly AppLanguage[] = ['en', 'ar'] as const;

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly translate = inject(TranslateService);
  private readonly preferences = inject(PreferenceStorage);
  private readonly document = inject(DOCUMENT);
  private readonly directionality = inject(Directionality);
  private readonly reloadPage = inject(PAGE_RELOADER);
  private readonly destroyRef = inject(DestroyRef);
  private readonly languageSignal = signal<AppLanguage>(
    normalizeLanguage(this.preferences.read<string>('language', 'en')),
  );

  private readonly catalogueSignal = signal(0);

  readonly language = this.languageSignal.asReadonly();
  readonly direction = computed<AppDirection>(() => directionForLanguage(this.languageSignal()));
  /**
   * Bumped once a language's catalogue has actually loaded. Anything that reads
   * translations imperatively (rather than through the pipe) must depend on
   * this — `instant()` returns the raw key until the fetch resolves.
   */
  readonly catalogueVersion = this.catalogueSignal.asReadonly();

  constructor() {
    this.translate.addLangs([...APP_LANGUAGES]);
    this.translate.setFallbackLang('en').pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.applyLanguage(this.languageSignal());
  }

  /**
   * Switching language reloads the document.
   *
   * `Accept-Language` is applied per request by the locale interceptor, so it
   * only affects calls made *after* the switch — everything already on screen
   * (list rows, enum labels, server-side validation messages) stays in the old
   * language until it is refetched. Reloading is what makes the whole surface
   * agree, and it is safe because the credential lives in `localStorage`.
   *
   * Note this discards unsaved form input; the router's unsaved-changes guard
   * cannot see a document reload.
   */
  use(language: AppLanguage): void {
    if (language === this.languageSignal()) {
      return;
    }

    this.languageSignal.set(language);
    this.applyLanguage(language);
    this.reloadPage();
  }

  instant(key: string, params?: Record<string, unknown>): string {
    const translated = this.translate.instant(key, params);
    return typeof translated === 'string' ? translated : key;
  }

  private applyLanguage(language: AppLanguage): void {
    this.preferences.write('language', language);
    this.document.documentElement.lang = language;

    const direction = directionForLanguage(language);
    this.document.documentElement.dir = direction;
    // Tagus's SCSS keys every RTL override on body.rtl-enabled (plan §8.3).
    this.document.body.classList.toggle('rtl-enabled', direction === 'rtl');

    /*
     * CDK overlays (menus, dialogs, tooltips) render outside the app root and
     * take their direction from `Directionality`, not from the document — so
     * without this they stay stuck in LTR while the rest of the UI flips, and
     * every overlay's logical padding resolves the wrong way round.
     */
    this.directionality.valueSignal.set(direction);
    this.directionality.change.emit(direction);
    this.translate
      .use(language)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.catalogueSignal.update((version) => version + 1),
        error: () => this.catalogueSignal.update((version) => version + 1),
      });
  }
}

export function directionForLanguage(language: AppLanguage): AppDirection {
  return language === 'ar' ? 'rtl' : 'ltr';
}

function isLanguage(value: string): value is AppLanguage {
  return APP_LANGUAGES.includes(value as AppLanguage);
}

function normalizeLanguage(value: string): AppLanguage {
  return isLanguage(value) ? value : 'en';
}
