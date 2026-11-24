import { ProductStatus, ProductType, WeightUnit } from '@domain/enums';
import { ProductFormValue, toProductUpdatePayload } from './product-form-payload';

describe('product cover payload', () => {
  const value: ProductFormValue = {
    en: { name: 'Product', description: '', meta_title: 'Product SEO', meta_description: '' },
    ar: { name: 'منتج', description: '', meta_title: '', meta_description: 'وصف المنتج' },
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

  it('sends localized SEO values and clears blank fields', () => {
    const payload = toProductUpdatePayload(value);
    expect(payload.en).toMatchObject({ meta_title: 'Product SEO', meta_description: null });
    expect(payload.ar).toMatchObject({ meta_title: null, meta_description: 'وصف المنتج' });
  });
});
