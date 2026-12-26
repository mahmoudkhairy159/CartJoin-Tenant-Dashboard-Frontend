import { DOCUMENT, registerLocaleData } from '@angular/common';
import { InjectionToken, LOCALE_ID, Provider, inject } from '@angular/core';
import localeAr from '@angular/common/locales/ar';

import { PreferenceStorage } from '@core/preferences/preference.storage';

/*
 * DatePipe/number formatting need CLDR data beyond the bundled "en-US".
 * Registering at import time keeps every consumer — DatePipe in templates and
 * formatDate() in column definitions — working for Arabic without each caller
 * having to know about it.
 */
registerLocaleData(localeAr);

export type AppLanguage = 'en' | 'ar';

/** Resolve the same language for the first catalogue and Angular formatters. */
export const INITIAL_LANGUAGE = new InjectionToken<AppLanguage>('Initial language', {
  factory: () => {
    const saved = inject(PreferenceStorage).read<unknown>('language', null);
    if (saved === 'en' || saved === 'ar') return saved;

    const location = inject(DOCUMENT).location;
    if (location?.pathname === '/auth/login') {
      const hint = new URLSearchParams(location.search).get('lang');
      if (hint === 'en' || hint === 'ar') return hint;
    }
    return 'en';
  },
});

/**
 * Supplies the bootstrap locale for Angular formatters. Catalogue changes and
 * localized list requests are driven by I18nService while the document stays mounted.
 */
export const APP_LOCALE_ID: Provider = {
  provide: LOCALE_ID,
  useFactory: () => (inject(INITIAL_LANGUAGE) === 'ar' ? 'ar' : 'en-US'),
};
