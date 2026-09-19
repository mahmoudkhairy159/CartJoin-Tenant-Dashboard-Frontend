import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { entityCommands } from '@shared/utils/entity-destinations';
import { seoEntityDestination } from './seo-meta.component';

describe('seoEntityDestination', () => {
  it('resolves the three entity types that have a detail screen', () => {
    expect(seoEntityDestination(SeoEntityType.PRODUCT)).toBe('product');
    expect(seoEntityDestination(SeoEntityType.CATEGORY)).toBe('category');
    expect(seoEntityDestination(SeoEntityType.BRAND)).toBe('brand');
  });

  /** A CMS page has an edit form and no detail route, so it stays text. */
  it('resolves to nothing for a page', () => {
    expect(seoEntityDestination(SeoEntityType.PAGE)).toBeNull();
  });

  it('addresses the record by the id the lookup used', () => {
    expect(entityCommands('product', 12)).toEqual(['/products', 12]);
    expect(entityCommands('product', null)).toBeNull();
  });
});
