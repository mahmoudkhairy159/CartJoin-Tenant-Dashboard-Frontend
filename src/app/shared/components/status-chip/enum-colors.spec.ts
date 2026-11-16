import * as enums from '@domain/enums';
import { CouponType, ProductStatus } from '@domain/enums';
import { enumColor } from './enum-colors';

describe('enum colors', () => {
  it('gives every member of every generated enum a distinct color', () => {
    for (const [name, source] of Object.entries(enums)) {
      if (!source || typeof source !== 'object' || Array.isArray(source) || name.endsWith('Labels'))
        continue;
      const values = Object.values(source) as (string | number)[];
      expect(new Set(values.map((value) => enumColor(name, value, {}))).size, name).toBe(
        values.length,
      );
    }
  });

  it('reserves semantic colors before allocating categories', () => {
    expect(enumColor('ProductStatus', ProductStatus.ACTIVE, {})).toBe('var(--appEnumGreen)');
    expect(enumColor('ProductStatus', ProductStatus.DRAFT, {})).toContain('--appEnumGrey');
    expect(enumColor('ProductStatus', ProductStatus.UNDER_REVIEW, {})).toBe('var(--appEnumAmber)');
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
    expect(enumColor('', 0, { 0: 'Disabled', 1: 'Enabled' })).toBe('var(--appEnumGrey)');
    expect(enumColor('', 1, { 0: 'Allowed', 1: 'Blocked' }, 'danger')).toBe('var(--appEnumRose)');
  });
});
