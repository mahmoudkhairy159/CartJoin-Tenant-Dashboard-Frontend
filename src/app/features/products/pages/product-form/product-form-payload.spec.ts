import { ProductStatus, ProductType, WeightUnit } from '@domain/enums';
import { ProductFormValue, toProductUpdatePayload } from './product-form-payload';

describe('product cover payload', () => {
  const value: ProductFormValue = {
    en: { name: 'Product', description: '' },
    ar: { name: 'منتج', description: '' },
    sku: 'SKU',
    type: ProductType.SIMPLE,
    status: ProductStatus.DRAFT,
    weight_unit: WeightUnit.KG,
    categories: [],
  };

  it('distinguishes an unchanged cover, replacement and explicit removal', () => {
    expect(toProductUpdatePayload(value)).not.toHaveProperty('image');
    const file = new File(['image'], 'cover.png', { type: 'image/png' });
    expect(toProductUpdatePayload(value, { image: file }).image).toBe(file);
    expect(toProductUpdatePayload(value, { image: null }).image).toBeNull();
  });
});
