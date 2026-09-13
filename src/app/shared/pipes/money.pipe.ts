import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/**
 * Display formatting for backend money strings.
 *
 * Money is a `DECIMAL(10,2)` string end-to-end and is never summed here; this
 * pipe only adds locale digit grouping, pins two decimals, and optionally
 * appends a currency code: `"1234.5"` → `"1,234.50"`, or `"1,234.50 EGP"`.
 *
 * Digits are always Latin (`numberingSystem: 'latn'`), so an Arabic operator
 * reads the same figures the API, the invoice PDF and the payment gateway
 * show. The caller wraps the output in `<bdi dir="ltr">` as before.
 *
 * Anything that is not a plain decimal — blank, `null`, `"abc"` — returns the
 * `empty` placeholder rather than `NaN`, and a value that the backend sent
 * with a sign keeps it.
 */
@Pipe({
  name: 'money',
  standalone: true,
  pure: true,
})
export class MoneyPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(
    value: string | number | null | undefined,
    currencyCode?: string | null,
    empty = '—',
  ): string {
    return formatMoney(value, this.locale, currencyCode, empty);
  }
}

const DECIMAL = /^[+-]?\d+(?:\.\d+)?$/;

export function formatMoney(
  value: string | number | null | undefined,
  locale: string,
  currencyCode?: string | null,
  empty = '—',
): string {
  if (value === null || value === undefined) {
    return empty;
  }

  const raw = typeof value === 'number' ? String(value) : value.trim();
  if (raw === '' || !DECIMAL.test(raw)) {
    return empty;
  }

  let formatted: string;
  try {
    formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      numberingSystem: 'latn',
    }).format(Number(raw));
  } catch {
    formatted = raw;
  }

  const code = currencyCode?.trim();
  return code ? `${formatted} ${code}` : formatted;
}
