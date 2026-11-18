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
 * Supplies the bootstrap locale for Angular formatters. Catalogue changes and
 * localized list requests are driven by I18nService while the document stays mounted.
 */
export const APP_LOCALE_ID: Provider = {
  provide: LOCALE_ID,
  useFactory: () =>
    inject(PreferenceStorage).read<string>('language', 'en') === 'ar' ? 'ar' : 'en-US',
};
