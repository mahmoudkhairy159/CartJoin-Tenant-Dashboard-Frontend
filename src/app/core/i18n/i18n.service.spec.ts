import { Directionality } from '@angular/cdk/bidi';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';
import { Observable, Subject, of } from 'rxjs';

import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { HttpActivityTracker } from '@core/interceptors/http-activity.interceptor';
import { ToastService } from '@core/notifications/toast.service';
import { APP_LOCALE_ID } from './app-locale';
import { DirectionService } from './direction.service';
import {
  I18nService,
  LANGUAGE_SWITCH_QUIET_MS,
  LANGUAGE_SWITCH_SETTLE_CAP_MS,
  LANGUAGE_SWITCHING_ATTRIBUTE,
} from './i18n.service';

describe('i18n and direction services', () => {
  /** Catalogue requests the test resolves by hand; absent = resolves at once. */
  let pending: Map<string, Subject<object>>;
  let translate: {
    addLangs: ReturnType<typeof vi.fn>;
    setFallbackLang: ReturnType<typeof vi.fn>;
    use: ReturnType<typeof vi.fn>;
    instant: ReturnType<typeof vi.fn>;
    setTranslation: ReturnType<typeof vi.fn>;
  };
  let toast: { error: ReturnType<typeof vi.fn> };

  function holdCatalogue(language: string): Subject<object> {
    const subject = new Subject<object>();
    pending.set(language, subject);
    return subject;
  }

  function configure(extraProviders: unknown[] = []): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslateService, useValue: translate },
        { provide: ToastService, useValue: toast },
        ...(extraProviders as never[]),
      ],
    });
  }

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.documentElement.removeAttribute(LANGUAGE_SWITCHING_ATTRIBUTE);
    pending = new Map();
    translate = {
      addLangs: vi.fn(),
      setFallbackLang: vi.fn(() => of({})),
      use: vi.fn((language: string): Observable<object> => pending.get(language) ?? of({})),
      instant: vi.fn((key: string) => key),
      setTranslation: vi.fn(),
    };
    toast = { error: vi.fn() };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('derives RTL direction from Arabic language', () => {
    configure();
    const i18n = TestBed.inject(I18nService);
    const direction = TestBed.inject(DirectionService);

    i18n.use('ar');

    expect(direction.direction()).toBe('rtl');
    expect(document.documentElement.dir).toBe('rtl');
  });

  /*
   * CDK overlays render outside the app root and read `Directionality` rather
   * than the document, so menus and dialogs stayed LTR while the rest of the
   * shell flipped — their logical padding resolved to the wrong side.
   */
  it('flips CDK overlays with the language, not just the document', () => {
    configure();
    const i18n = TestBed.inject(I18nService);
    const directionality = TestBed.inject(Directionality);
    const emitted: string[] = [];
    directionality.change.subscribe((value) => emitted.push(value));

    i18n.use('ar');
    expect(directionality.valueSignal()).toBe('rtl');

    i18n.use('en');
    expect(directionality.valueSignal()).toBe('ltr');
    expect(emitted).toEqual(['rtl', 'ltr']);
  });

  it('refreshes localized lists once per language change and persists the preference', () => {
    configure();
    const i18n = TestBed.inject(I18nService);
    const refresh = vi.fn();
    const unsubscribe = onDashboardLanguageChange(refresh);
    i18n.use('ar');
    i18n.use('ar');
    unsubscribe();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ui.language')).toContain('ar');
  });

  describe('staged switch', () => {
    it('keeps dir, lang and Directionality on the old language until the catalogue resolves', () => {
      configure();
      const i18n = TestBed.inject(I18nService);
      const directionality = TestBed.inject(Directionality);
      const catalogue = holdCatalogue('ar');

      i18n.use('ar');

      expect(i18n.switching()).toBe(true);
      expect(i18n.pendingLanguage()).toBe('ar');
      expect(document.documentElement.hasAttribute(LANGUAGE_SWITCHING_ATTRIBUTE)).toBe(true);
      expect(i18n.language()).toBe('en');
      expect(document.documentElement.dir).toBe('ltr');
      expect(document.documentElement.lang).toBe('en');
      expect(directionality.valueSignal()).toBe('ltr');
      expect(localStorage.getItem('ui.language')).not.toContain('ar');

      catalogue.next({});

      expect(i18n.language()).toBe('ar');
      expect(document.documentElement.dir).toBe('rtl');
      expect(document.documentElement.lang).toBe('ar');
      expect(directionality.valueSignal()).toBe('rtl');
      expect(i18n.pendingLanguage()).toBeNull();
    });

    it('notifies the dashboard only after the flip, never before', () => {
      configure();
      const i18n = TestBed.inject(I18nService);
      const catalogue = holdCatalogue('ar');
      const seen: { dir: string; language: string; version: number }[] = [];
      const unsubscribe = onDashboardLanguageChange(() =>
        seen.push({
          dir: document.documentElement.dir,
          language: i18n.language(),
          version: i18n.catalogueVersion(),
        }),
      );
      const versionBefore = i18n.catalogueVersion();

      i18n.use('ar');
      expect(seen).toEqual([]);

      catalogue.next({});
      unsubscribe();

      expect(seen).toEqual([{ dir: 'rtl', language: 'ar', version: versionBefore + 1 }]);
    });

    it('stays on the old language and shows the error toast when the catalogue fails', () => {
      configure();
      const i18n = TestBed.inject(I18nService);
      const refresh = vi.fn();
      const unsubscribe = onDashboardLanguageChange(refresh);
      const catalogue = holdCatalogue('ar');

      i18n.use('ar');
      catalogue.error(new Error('offline'));
      unsubscribe();

      expect(i18n.language()).toBe('en');
      expect(document.documentElement.dir).toBe('ltr');
      expect(i18n.switching()).toBe(false);
      expect(document.documentElement.hasAttribute(LANGUAGE_SWITCHING_ATTRIBUTE)).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith('nav.languageSwitchFailed');
    });

    it('keeps the visible language when a cancelled catalogue arrives late', () => {
      const arabic = new Subject<{ greeting: string }>();
      const loader = {
        getTranslation: (lang: string) => (lang === 'ar' ? arabic : of({ greeting: 'Hello' })),
      };
      TestBed.configureTestingModule({
        providers: [
          provideTranslateService({ loader: { provide: TranslateLoader, useValue: loader } }),
        ],
      });
      const i18n = TestBed.inject(I18nService);
      i18n.use('ar');
      i18n.use('en');
      arabic.next({ greeting: 'مرحبا' });
      arabic.complete();

      expect(i18n.instant('greeting')).toBe('Hello');
      expect(i18n.language()).toBe('en');
      expect(document.documentElement.dir).toBe('ltr');
      expect(i18n.switching()).toBe(false);
    });

    it('stays switching until requests started after the flip settle', () => {
      vi.useFakeTimers();
      configure();
      const i18n = TestBed.inject(I18nService);
      const activity = TestBed.inject(HttpActivityTracker);
      // In flight before the flip: must not hold the dim.
      activity.start();

      // Lists refetch synchronously from the language event, inside the flip.
      let refetch = 0;
      const unsubscribe = onDashboardLanguageChange(() => (refetch = activity.start()));
      i18n.use('ar');
      unsubscribe();

      vi.advanceTimersByTime(LANGUAGE_SWITCH_QUIET_MS * 5);
      expect(i18n.switching()).toBe(true);

      activity.finish(refetch);
      expect(i18n.switching()).toBe(true);
      vi.advanceTimersByTime(LANGUAGE_SWITCH_QUIET_MS);

      expect(i18n.switching()).toBe(false);
      expect(document.documentElement.hasAttribute(LANGUAGE_SWITCHING_ATTRIBUTE)).toBe(false);
    });

    it('exits switching after a quiet window when the flip starts no requests', () => {
      vi.useFakeTimers();
      configure();
      const i18n = TestBed.inject(I18nService);

      i18n.use('ar');
      expect(i18n.switching()).toBe(true);

      vi.advanceTimersByTime(LANGUAGE_SWITCH_QUIET_MS);
      expect(i18n.switching()).toBe(false);
    });

    it('caps the dim when post-flip requests never settle', () => {
      vi.useFakeTimers();
      configure();
      const i18n = TestBed.inject(I18nService);
      const activity = TestBed.inject(HttpActivityTracker);

      i18n.use('ar');
      activity.start();

      vi.advanceTimersByTime(LANGUAGE_SWITCH_SETTLE_CAP_MS - 1);
      expect(i18n.switching()).toBe(true);
      vi.advanceTimersByTime(1);
      expect(i18n.switching()).toBe(false);
    });
  });

  describe('initial boot', () => {
    describe('owner setup handoff', () => {
      const originalUrl = location.href;

      afterEach(() => history.replaceState(history.state, '', originalUrl));

      it.each([
        ['/auth/login?workspace=new-shop&lang=ar', null, 'ar'],
        ['/auth/login?workspace=new-shop&lang=en', null, 'en'],
        ['/auth/login?workspace=new-shop&lang=ar', 'en', 'en'],
        ['/auth/login?workspace=new-shop&lang=en', 'ar', 'ar'],
        ['/auth/login?workspace=new-shop&lang=ar', 'invalid', 'ar'],
        ['/auth/login?workspace=new-shop&lang=invalid', null, 'en'],
        ['/dashboard?workspace=new-shop&lang=ar', null, 'en'],
      ] as const)('starts %s with saved language %s in %s', (url, stored, expected) => {
        history.replaceState(history.state, '', url);
        if (stored) localStorage.setItem('ui.language', JSON.stringify(stored));
        configure([APP_LOCALE_ID]);

        expect(TestBed.inject(LOCALE_ID)).toBe(expected === 'ar' ? 'ar' : 'en-US');
        const i18n = TestBed.inject(I18nService);
        expect(i18n.language()).toBe(expected);
        expect(translate.use).toHaveBeenCalledWith(expected);
        expect(document.documentElement.dir).toBe(expected === 'ar' ? 'rtl' : 'ltr');
        expect(i18n.switching()).toBe(false);
      });
    });

    it('applies the stored language immediately without dimming', () => {
      localStorage.setItem('ui.language', JSON.stringify('ar'));
      configure();
      const i18n = TestBed.inject(I18nService);

      expect(i18n.language()).toBe('ar');
      expect(document.documentElement.dir).toBe('rtl');
      expect(i18n.switching()).toBe(false);
    });

    it.each(['en', 'ar'] as const)('loads only the selected %s catalogue at boot', (lang) => {
      vi.useFakeTimers();
      localStorage.setItem('ui.language', JSON.stringify(lang));
      configure();
      TestBed.inject(I18nService);
      vi.advanceTimersByTime(5000);
      expect(translate.use).toHaveBeenCalledExactlyOnceWith(lang);
      expect(translate.setFallbackLang).not.toHaveBeenCalled();
    });

    it('falls back to English on an unavailable Arabic file and keeps the preference', () => {
      localStorage.setItem('ui.language', JSON.stringify('ar'));
      const arabic = holdCatalogue('ar');
      configure();
      const i18n = TestBed.inject(I18nService);
      arabic.error(new Error('offline'));
      expect(translate.use).toHaveBeenLastCalledWith('en');
      expect(i18n.language()).toBe('en');
      expect(document.documentElement.dir).toBe('ltr');
      expect(localStorage.getItem('ui.language')).toBe(JSON.stringify('ar'));
    });
  });
});
