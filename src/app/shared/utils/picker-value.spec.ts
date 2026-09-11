import {
  dateBeforeTodayMax,
  formatDateOnly,
  materialPickerLocale,
  parseDateOnly,
} from './picker-value';

describe('picker-value', () => {
  describe('formatDateOnly', () => {
    it('emits the platform wire format from a local date, never a UTC shift', () => {
      // Constructed local; `toISOString()` would render 1997-12-21 anywhere east
      // of UTC, which is exactly the off-by-one this helper exists to avoid.
      expect(formatDateOnly(new Date(1997, 11, 22))).toBe('1997-12-22');
      expect(formatDateOnly(new Date(2026, 0, 5))).toBe('2026-01-05');
    });
  });

  describe('parseDateOnly', () => {
    it('reads the wire format back', () => {
      const parsed = parseDateOnly('1997-12-22');
      expect(parsed).not.toBeNull();
      expect(formatDateOnly(parsed!)).toBe('1997-12-22');
    });

    it('reads the English display format as month-first', () => {
      expect(formatDateOnly(parseDateOnly('12/22/1997', 'en')!)).toBe('1997-12-22');
    });

    it('reads the Arabic display format as day-first', () => {
      expect(formatDateOnly(parseDateOnly('22/12/1997', 'ar')!)).toBe('1997-12-22');
    });

    it('round-trips exactly what Intl renders for Arabic, bidi marks and all', () => {
      /*
       * `new Intl.DateTimeFormat('ar').format(...)` returns
       * "22‏/12‏/1997" — a RIGHT-TO-LEFT MARK sits before each
       * separator. The field displays that string, so the operator can edit it
       * and hand it straight back; before the marks were stripped the
       * separator regex never matched and the typed date was silently dropped.
       */
      const rendered = new Intl.DateTimeFormat('ar').format(new Date(1997, 11, 22));
      expect(rendered).toContain('‏');
      expect(formatDateOnly(parseDateOnly(rendered, 'ar')!)).toBe('1997-12-22');
    });

    it('accepts Arabic-Indic and Extended Arabic-Indic digits', () => {
      expect(formatDateOnly(parseDateOnly('٢٢/١٢/١٩٩٧', 'ar')!)).toBe('1997-12-22');
      expect(formatDateOnly(parseDateOnly('۲۲/۱۲/۱۹۹۷', 'ar')!)).toBe('1997-12-22');
    });

    it('rejects empty, malformed and non-existent dates', () => {
      expect(parseDateOnly('')).toBeNull();
      expect(parseDateOnly('   ')).toBeNull();
      expect(parseDateOnly('not a date')).toBeNull();
      // Rolls over to 1 March if constructed naively, so it must be rejected.
      expect(parseDateOnly('1997-02-30')).toBeNull();
      expect(parseDateOnly('13/22/1997', 'en')).toBeNull();
    });
  });

  describe('dateBeforeTodayMax', () => {
    it('is yesterday, matching the backend "before:today" rule', () => {
      expect(dateBeforeTodayMax(new Date(2026, 7, 22))).toBe('2026-08-21');
    });

    it('crosses month and year boundaries', () => {
      expect(dateBeforeTodayMax(new Date(2026, 7, 1))).toBe('2026-07-31');
      expect(dateBeforeTodayMax(new Date(2026, 0, 1))).toBe('2025-12-31');
    });
  });

  describe('materialPickerLocale', () => {
    it('maps the app language onto a locale the date adapter understands', () => {
      expect(materialPickerLocale('ar')).toBe('ar');
      expect(materialPickerLocale('en')).toBe('en-US');
    });
  });
});
