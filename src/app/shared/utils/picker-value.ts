/**
 * Date-only helpers for `app-date-field`. Times live in `clock-time.ts` — the
 * two are separate because the platform stores them differently: a birth date
 * is a plain `YYYY-MM-DD` string, while working-hour slots come back as full
 * ISO timestamps that must never be fed through `new Date()`.
 */
import { MatDateFormats, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { MatDatepickerIntl } from '@angular/material/datepicker';

import { AppLanguage } from '@core/i18n/i18n.service';

/** Native-adapter formats; dates follow the active locale. */
export const APP_PICKER_DATE_FORMATS: MatDateFormats = {
  parse: MAT_NATIVE_DATE_FORMATS.parse,
  display: { ...MAT_NATIVE_DATE_FORMATS.display },
};

export function materialPickerLocale(language: AppLanguage): string {
  return language === 'ar' ? 'ar' : 'en-US';
}

export function localizeCalendar(
  intl: MatDatepickerIntl,
  translate: (key: string) => string,
): void {
  intl.calendarLabel = translate('pickers.calendarLabel');
  intl.openCalendarLabel = translate('pickers.openDate');
  intl.closeCalendarLabel = translate('pickers.closeDate');
  intl.prevMonthLabel = translate('pickers.previousMonth');
  intl.nextMonthLabel = translate('pickers.nextMonth');
  intl.prevYearLabel = translate('pickers.previousYear');
  intl.nextYearLabel = translate('pickers.nextYear');
  intl.prevMultiYearLabel = translate('pickers.previousYears');
  intl.nextMultiYearLabel = translate('pickers.nextYears');
  intl.switchToMonthViewLabel = translate('pickers.switchToMonth');
  intl.switchToMultiYearViewLabel = translate('pickers.switchToYear');
  intl.changes.next();
}

export function formatDateOnly(value: Date): string {
  return [
    String(value.getFullYear()).padStart(4, '0'),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0'),
  ].join('-');
}

export function parseDateOnly(value: string, language: AppLanguage = 'en'): Date | null {
  const normalized = normalizeDigits(value).trim();
  if (!normalized) {
    return null;
  }

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized);
  if (iso) {
    return createLocalDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const local = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(normalized);
  if (!local) {
    return null;
  }

  const first = Number(local[1]);
  const second = Number(local[2]);
  const year = Number(local[3]);
  return language === 'ar'
    ? createLocalDate(year, second, first)
    : createLocalDate(year, first, second);
}

export function dateBeforeTodayMax(reference = new Date()): string {
  const yesterday = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  yesterday.setDate(yesterday.getDate() - 1);
  return formatDateOnly(yesterday);
}

function createLocalDate(year: number, month: number, day: number): Date | null {
  const value = new Date(year, month - 1, day);
  return value.getFullYear() === year && value.getMonth() === month - 1 && value.getDate() === day
    ? value
    : null;
}

function normalizeDigits(value: string): string {
  return (
    value
      .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      /*
       * Intl inserts bidi control marks into Arabic dates —
       * `ar` formats 22 Dec 1997 as "22‏/12‏/1997", with a RIGHT-TO-LEFT
       * MARK before each separator. Without stripping them the separator regex
       * never matches, so re-parsing what the field itself displayed silently
       * failed and the typed date was discarded.
       */
      .replace(/[‎‏؜]/g, '')
  );
}
