import { Directionality } from '@angular/cdk/bidi';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateLoader, TranslateService } from '@ngx-translate/core';
import { Subscription, take } from 'rxjs';

import { notifyDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { HttpActivityTracker } from '@core/interceptors/http-activity.interceptor';
import { ToastService } from '@core/notifications/toast.service';
import { PreferenceStorage } from '@core/preferences/preference.storage';

export type AppLanguage = 'en' | 'ar';
export type AppDirection = 'ltr' | 'rtl';

export const APP_LANGUAGES: readonly AppLanguage[] = ['en', 'ar'] as const;

/** Upper bound on how long the content stays dimmed after the flip. */
export const LANGUAGE_SWITCH_SETTLE_CAP_MS = 2500;
/**
 * Quiet window after the flip (and after each finished request) before the
 * switch is considered settled. Lists refetch from effects and listeners that
 * run just after `notifyDashboardLanguageChange()`, so their requests start a
 * beat later than the flip itself.
 */
export const LANGUAGE_SWITCH_QUIET_MS = 60;
/** Attribute on `<html>` while a language switch is in progress. */
export const LANGUAGE_SWITCHING_ATTRIBUTE = 'data-lang-switching';

/**
 * Owns the UI language, document direction and the switch between them.
 *
 * A switch is staged so the shell never shows a half-switched state (RTL
 * layout around English copy and English API data):
 *
 * 1. `switching` turns on — the main content dims and the language control
 *    shows a busy state; nothing else changes yet.
 * 2. The new catalogue loads. On failure the old language stays and an error
 *    toast is shown.
 * 3. In one synchronous step: language signal, stored preference, `<html>`
 *    lang/dir, CDK `Directionality`, catalogue version, and the dashboard
 *    language event that makes lists refetch with the new `Accept-Language`.
 * 4. `switching` stays on until the API requests started after the flip have
 *    settled (see {@link HttpActivityTracker}), capped at
 *    {@link LANGUAGE_SWITCH_SETTLE_CAP_MS}.
 *
 * The first load applies the stored language immediately, without dimming,
 * then preloads the other catalogue at idle so most switches skip step 2's
 * network wait.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly translate = inject(TranslateService);
  private readonly loader = inject(TranslateLoader, { optional: true });
  private readonly preferences = inject(PreferenceStorage);
  private readonly document = inject(DOCUMENT);
  private readonly directionality = inject(Directionality);
  private readonly activity = inject(HttpActivityTracker);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly languageSignal = signal<AppLanguage>(
    normalizeLanguage(this.preferences.read<string>('language', 'en')),
  );

  private readonly catalogueSignal = signal(0);
  private readonly switchingSignal = signal(false);
  private readonly pendingSignal = signal<AppLanguage | null>(null);

  /** Bumped per switch so callbacks from a superseded switch are ignored. */
  private switchToken = 0;
  private catalogueRequest: Subscription | null = null;
  private settleCleanup: (() => void) | null = null;
  private preloadScheduled = false;

  readonly language = this.languageSignal.asReadonly();
  readonly direction = computed<AppDirection>(() => directionForLanguage(this.languageSignal()));
  /** True from the click until the post-switch refetch settles (or the cap). */
  readonly switching = this.switchingSignal.asReadonly();
  /** The language a switch is heading to, while its catalogue is loading. */
  readonly pendingLanguage = this.pendingSignal.asReadonly();
  /**
   * Bumped once a language's catalogue has actually loaded. Anything that reads
   * translations imperatively (rather than through the pipe) must depend on
   * this — `instant()` returns the raw key until the fetch resolves.
   */
  readonly catalogueVersion = this.catalogueSignal.asReadonly();

  constructor() {
    this.translate.addLangs([...APP_LANGUAGES]);
    this.translate.setFallbackLang('en').pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.destroyRef.onDestroy(() => this.cancelSwitch());

    // Initial boot: apply the stored language straight away (no dimming) —
    // there is no previous language on screen to protect.
    const initial = this.languageSignal();
    this.applyDocumentLanguage(initial);
    this.translate
      .use(initial)
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bumpCatalogue();
          this.schedulePreload();
        },
        error: () => this.bumpCatalogue(),
      });
  }

  use(language: AppLanguage): void {
    const target = this.pendingSignal() ?? this.languageSignal();
    if (language === target) {
      return;
    }

    this.cancelSwitch();
    if (language === this.languageSignal()) {
      // Clicked back to the language already on screen before the other
      // catalogue arrived: abandoning the pending switch is enough.
      return;
    }

    const token = ++this.switchToken;
    this.pendingSignal.set(language);
    this.setSwitching(true);

    this.catalogueRequest = this.translate
      .use(language)
      .pipe(take(1))
      .subscribe({
        next: () => {
          if (token !== this.switchToken) return;
          this.catalogueRequest = null;
          // Marked before the flip: the refetch starts synchronously inside it.
          const mark = this.activity.mark();
          this.commit(language);
          this.awaitSettle(token, mark);
        },
        error: () => {
          if (token !== this.switchToken) return;
          this.catalogueRequest = null;
          this.pendingSignal.set(null);
          this.setSwitching(false);
          this.injector.get(ToastService).error('nav.languageSwitchFailed');
        },
      });
  }

  instant(key: string, params?: Record<string, unknown>): string {
    const translated = this.translate.instant(key, params);
    return typeof translated === 'string' ? translated : key;
  }

  /** Step 3: everything that makes the new language visible, in one tick. */
  private commit(language: AppLanguage): void {
    this.pendingSignal.set(null);
    this.languageSignal.set(language);
    this.applyDocumentLanguage(language);
    this.bumpCatalogue();
    notifyDashboardLanguageChange();
  }

  private applyDocumentLanguage(language: AppLanguage): void {
    this.preferences.write('language', language);
    this.document.documentElement.lang = language;

    const direction = directionForLanguage(language);
    this.document.documentElement.dir = direction;
    // Tagus's SCSS keys RTL overrides on body.rtl-enabled (plan §8.3).
    this.document.body.classList.toggle('rtl-enabled', direction === 'rtl');

    /*
     * CDK overlays (menus, dialogs, tooltips) render outside the app root and
     * take their direction from `Directionality`, not from the document — so
     * without this they stay stuck in LTR while the rest of the UI flips, and
     * every overlay's logical padding resolves the wrong way round.
     */
    this.directionality.valueSignal.set(direction);
    this.directionality.change.emit(direction);
  }

  /** Step 4: leave `switching` once post-flip requests settle, or at the cap. */
  private awaitSettle(token: number, mark: number): void {
    let quietTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (): void => {
      if (token !== this.switchToken) return;
      this.clearSettle();
      this.setSwitching(false);
    };
    const scheduleCheck = (): void => {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(() => {
        if (!this.activity.hasActiveSince(mark)) finish();
      }, LANGUAGE_SWITCH_QUIET_MS);
    };

    const capTimer = setTimeout(finish, LANGUAGE_SWITCH_SETTLE_CAP_MS);
    const settled = this.activity.settled.subscribe(scheduleCheck);
    scheduleCheck();

    this.settleCleanup = () => {
      clearTimeout(quietTimer);
      clearTimeout(capTimer);
      settled.unsubscribe();
    };
  }

  private cancelSwitch(): void {
    this.switchToken++;
    this.catalogueRequest?.unsubscribe();
    this.catalogueRequest = null;
    this.clearSettle();
    this.pendingSignal.set(null);
    this.setSwitching(false);
  }

  private clearSettle(): void {
    this.settleCleanup?.();
    this.settleCleanup = null;
  }

  private setSwitching(on: boolean): void {
    this.switchingSignal.set(on);
    this.document.documentElement.toggleAttribute(LANGUAGE_SWITCHING_ATTRIBUTE, on);
  }

  private bumpCatalogue(): void {
    this.catalogueSignal.update((version) => version + 1);
  }

  /**
   * Fetches the other language's catalogue into the translate store once the
   * browser is idle, so a later switch resolves from memory. Uses the
   * configured loader directly: `translate.use()` would switch the UI.
   */
  private schedulePreload(): void {
    const loader = this.loader;
    const view = this.document.defaultView;
    if (!loader || !view || this.preloadScheduled) return;
    this.preloadScheduled = true;

    const preload = (): void => {
      const other = APP_LANGUAGES.find((language) => language !== this.languageSignal());
      if (!other || this.pendingSignal() === other) return;
      loader
        .getTranslation(other)
        .pipe(take(1), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (translations) => {
            // A switch that started meanwhile loads (and owns) it already.
            if (this.pendingSignal() === other || this.languageSignal() === other) return;
            this.translate.setTranslation(other, translations);
          },
          // Best effort: the switch itself fetches and reports failures.
          error: () => undefined,
        });
    };

    if (typeof view.requestIdleCallback === 'function') {
      const handle = view.requestIdleCallback(preload, { timeout: 5000 });
      this.destroyRef.onDestroy(() => view.cancelIdleCallback(handle));
    } else {
      const handle = view.setTimeout(preload, 1500);
      this.destroyRef.onDestroy(() => view.clearTimeout(handle));
    }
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
