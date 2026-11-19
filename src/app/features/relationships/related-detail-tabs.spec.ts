import { relatedDetailTabs } from './related-detail-tabs';

/**
 * The registry's contract, per CLAUDE.md: a related tab may only exist where
 * the parent filter has been verified in the backend's filter class *and* its
 * controller whitelist. A tab resting on a query parameter the API ignores
 * renders an unfiltered list that looks scoped — worse than no tab.
 */
describe('relatedDetailTabs', () => {
  it('offers exact order-scoped commerce tabs behind their own permissions', () => {
    const tabs = relatedDetailTabs('order', 42);

    expect(tabs.map(({ id, scope, permission }) => ({ id, scope, permission }))).toEqual([
      { id: 'payments', scope: { orderId: 42 }, permission: 'payments.show' },
      { id: 'refunds', scope: { orderId: 42 }, permission: 'refunds.show' },
      { id: 'returns', scope: { orderId: 42 }, permission: 'returns.show' },
      { id: 'shipments', scope: { orderId: 42 }, permission: 'shipments.show' },
      { id: 'credit-notes', scope: { orderId: 42 }, permission: 'credit-notes.show' },
    ]);
  });

  it('scopes the FAQ tab by the parent category', () => {
    // `FaqFilter::faqCategoryId`, whitelisted by
    // `Tenant\FaqController::indexFilters()`.
    const tabs = relatedDetailTabs('faq-category', 7);

    expect(tabs).toHaveLength(1);
    expect(tabs[0]!.id).toBe('faqs');
    expect(tabs[0]!.scope).toEqual({ faqCategoryId: 7 });
    expect(tabs[0]!.permission).toBe('faqs.show');
  });

  it('offers nothing for a parent with no verified filter', () => {
    // Nothing in any module accepts a `cmsPageId`, `contentBlockId` or
    // `navigationMenuId`, so these three detail screens carry no related tab
    // even though they now exist.
    for (const type of ['cms-page', 'content-block', 'navigation-menu'] as const) {
      expect(relatedDetailTabs(type, 3), type).toEqual([]);
    }
  });

  it('never emits a tab scoped to a missing parent id', () => {
    // A null id would scope the list to nothing and silently show an empty
    // table rather than the parent's children.
    for (const id of [null, undefined, 0]) {
      for (const tab of relatedDetailTabs('faq-category', id)) {
        expect(Object.values(tab.scope ?? {}), String(id)).not.toContain(id);
      }
    }
  });

  it('never scopes a tab by a tenant id', () => {
    // Hard rule 1: the acting store is a JWT claim resolved server-side, so it
    // is never a scope key on this surface.
    for (const type of ['faq-category', 'category', 'tenant-role', 'user', 'order'] as const) {
      for (const tab of relatedDetailTabs(type, 1)) {
        expect(Object.keys(tab.scope ?? {}), `${type}/${tab.id}`).not.toContain('tenantId');
        expect(Object.keys(tab.scope ?? {}), `${type}/${tab.id}`).not.toContain('tenant_id');
      }
    }
  });
});
