import { registerLocaleData } from '@angular/common';
import { LOCALE_ID, Provider, inject } from '@angular/core';
import localeAr from '@angular/common/locales/ar';

import { PreferenceStorage } from '@core/preferences/preference.storage';

/*
 * DatePipe/number formatting need CLDR data beyond the bundled "en-US".
 * Registering at import time keeps every consumer — DatePipe in templates and
 * formatDate() in column definitions — working for Arabic without each caller
 * having to know about it.
 */
registerLocaleData(localeAr);

/**
 * Resolves `LOCALE_ID` from the persisted language preference. Language
 * switches reload the document (see I18nService), so reading at bootstrap is
 * always in sync with the catalogue the app renders with.
 */
export const APP_LOCALE_ID: Provider = {
  provide: LOCALE_ID,
  useFactory: () =>
    inject(PreferenceStorage).read<string>('language', 'en') === 'ar' ? 'ar' : 'en-US',
};
