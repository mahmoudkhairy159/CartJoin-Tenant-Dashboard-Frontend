import * as enums from '@domain/enums';
import { CouponType, ProductStatus } from '@domain/enums';
import { enumColor, enumTone } from './enum-colors';

const TONES = ['success', 'warning', 'danger', 'info', 'neutral'];

describe('enum colors', () => {
  it('paints every member of every generated enum with one of the five semantic tones', () => {
    for (const [name, source] of Object.entries(enums)) {
      if (!source || typeof source !== 'object' || Array.isArray(source) || name.endsWith('Labels'))
        continue;
      for (const value of Object.values(source) as (string | number)[]) {
        expect(TONES, `${name}.${value}`).toContain(enumTone(name, value, {}));
      }
    }
  });

  it('maps known states semantically and leaves the rest neutral', () => {
    expect(enumColor('ProductStatus', ProductStatus.ACTIVE, {})).toBe('var(--cj-success)');
    expect(enumTone('ProductStatus', ProductStatus.DRAFT, {})).toBe('neutral');
    expect(enumColor('ProductStatus', ProductStatus.UNDER_REVIEW, {})).toBe('var(--cj-warning)');
    expect(enumTone('CouponType', CouponType.FIXED, {})).toBe('neutral');
  });

  it('keeps colors stable across locale, label order and legacy variant overrides', () => {
    const english = { percentage: 'Percentage', fixed: 'Fixed', free_shipping: 'Free shipping' };
    const arabic = { free_shipping: 'شحن مجاني', fixed: 'مبلغ ثابت', percentage: 'نسبة مئوية' };
    for (const value of Object.values(CouponType)) {
      expect(enumColor('CouponType', value, english, 'neutral')).toBe(
        enumColor('CouponType', value, arabic, 'success'),
      );
    }
  });

  it('keeps disabled boolean chips neutral and inverted blocked flags negative', () => {
    expect(enumTone('', 0, { 0: 'Disabled', 1: 'Enabled' })).toBe('neutral');
    expect(enumColor('', 1, { 0: 'Allowed', 1: 'Blocked' }, 'danger')).toBe('var(--cj-danger)');
  });
});
