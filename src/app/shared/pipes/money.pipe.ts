import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

/**
 * Display formatting for backend money strings.
 *
 * Money is a `DECIMAL(10,2)` string end-to-end and is never summed here; this
 * pipe only adds locale digit grouping and optionally appends a currency code:
 * `"1234.5"` → `"1,234.50"`, or `"1,234.50 EGP"`.
 *
 * Fraction digits follow the currency once a code is supplied: the defaults
 * Intl resolves for it (EGP 2, KWD 3, JPY 0) rather than a hard-coded 2. The
 * code stays a suffix, appended after a plainly formatted number, so the shape
 * of every existing display is unchanged. Without a code the two decimals of
 * `DECIMAL(10,2)` are used as before.
 *
 * Digits are always Latin (`numberingSystem: 'latn'`), so an Arabic operator
 * reads the same figures the API, the invoice PDF and the payment gateway
 * show. The caller wraps the output in `<bdi dir="ltr">` as before.
 *
 * Anything that is not a plain decimal — blank, `null`, `"abc"` — returns the
 * `empty` placeholder rather than `NaN`, and a value that the backend sent
 * with a sign keeps it. An unrecognised currency code falls back to two
 * decimals rather than throwing.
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

/** Locale+code → the fraction-digit defaults Intl resolves for that currency. */
const CURRENCY_DIGITS = new Map<string, { min: number; max: number }>();

function currencyFractionDigits(locale: string, code: string): { min: number; max: number } {
  const key = `${locale}|${code}`;
  let digits = CURRENCY_DIGITS.get(key);
  if (!digits) {
    try {
      const resolved = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: code,
      }).resolvedOptions();
      const min = resolved.minimumFractionDigits ?? 2;
      digits = { min, max: resolved.maximumFractionDigits ?? min };
    } catch {
      // An unknown code (or an environment without full ICU) keeps the
      // DECIMAL(10,2) behaviour instead of breaking the render pass.
      digits = { min: 2, max: 2 };
    }
    CURRENCY_DIGITS.set(key, digits);
  }
  return digits;
}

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

  const code = currencyCode?.trim();
  const { min } = code ? currencyFractionDigits(locale, code) : { min: 2 };

  // Group the integer as text: DECIMAL values can exceed Number's safe range.
  const sign = raw[0] === '-' ? '-' : '';
  const unsigned = /^[+-]/.test(raw) ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = fraction.padEnd(min, '0');
  const formatted = `${sign}${grouped}${decimals ? `.${decimals}` : ''}`;

  return code ? `${formatted} ${code}` : formatted;
}
