import { I18nService } from '@core/i18n/i18n.service';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionRuleStatus } from '@domain/enums/commission-rule-status';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionAdjustment, CommissionRule } from '@domain/models/commission.model';
import { entityCommands } from '@shared/utils/entity-destinations';
import { adjustmentColumns, ruleColumns, ruleScopeReference } from './commission-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;

function rule(scope: Partial<CommissionRule>): CommissionRule {
  return {
    id: 3,
    vendor_id: null,
    product_id: null,
    category_id: null,
    type: CommissionRuleType.PERCENTAGE,
    type_label: null,
    value: '10.00',
    priority: 1,
    status: CommissionRuleStatus.ACTIVE,
    status_label: null,
    created_at: null,
    updated_at: null,
    ...scope,
  };
}

function adjustment(orderId: number | null): CommissionAdjustment {
  return {
    id: 9,
    vendor_id: 4,
    currency_id: 1,
    order_id: orderId,
    order_item_id: null,
    order_item_commission_id: null,
    refund_id: null,
    amount: '-5.00',
    type: CommissionAdjustmentType.CORRECTION,
    type_label: null,
    reason: null,
    metadata: null,
    actor_type: null,
    actor_id: null,
    created_at: null,
  };
}

/**
 * The scope cell is derived — the API has no field naming the scope column —
 * so the link follows whichever of `product_id` / `category_id` is set.
 */
describe('ruleScopeReference', () => {
  it('points a product-scoped rule at the product', () => {
    const reference = ruleScopeReference(rule({ product_id: 77 }));

    expect(reference).toEqual({ type: 'product', id: 77 });
    expect(entityCommands(reference.type, reference.id)).toEqual(['/products', 77]);
  });

  it('points a category-scoped rule at the category', () => {
    const reference = ruleScopeReference(rule({ category_id: 12 }));

    expect(reference).toEqual({ type: 'category', id: 12 });
    expect(entityCommands(reference.type, reference.id)).toEqual(['/categories', 12]);
  });

  /**
   * A vendor-scoped rule carries a `vendors.id`, which `/tenant-vendors/:id`
   * does not accept, and a tenant-wide rule scopes to nothing at all. Both
   * resolve to a null id so the kind label stays readable text.
   */
  it('builds no link for a vendor-scoped or tenant-wide rule', () => {
    const vendorScoped = ruleScopeReference(rule({ vendor_id: 4 }));
    const tenantWide = ruleScopeReference(rule({}));

    expect(entityCommands(vendorScoped.type, vendorScoped.id)).toBeNull();
    expect(entityCommands(tenantWide.type, tenantWide.id)).toBeNull();
  });

  it('is wired to the scope column', () => {
    const scope = ruleColumns(i18n).find((column) => column.key === 'scope');

    expect(scope?.reference?.(rule({ product_id: 77 }))).toEqual({ type: 'product', id: 77 });
  });

  /**
   * Unlike a rule's scope, an adjustment row now carries `tenant_vendor_id`
   * — the association row id `/tenant-vendors/:id` accepts — so the vendor
   * cell links. A row without an association row keeps a null id, which
   * `entityCommands` resolves to no link at all.
   */
  it('links the adjustment vendor cell by the association id', () => {
    const vendor = adjustmentColumns(i18n, 'en', () => 'USD').find(
      (column) => column.key === 'vendor_id',
    );

    const linked = vendor?.reference?.({ vendor_id: 4, tenant_vendor_id: 91 } as never);
    expect(linked).toEqual({ type: 'tenant-vendor', id: 91 });
    expect(entityCommands('tenant-vendor', 91)).toEqual(['/tenant-vendors', 91]);

    const unlinked = vendor?.reference?.({ vendor_id: 4, tenant_vendor_id: null } as never);
    expect(entityCommands('tenant-vendor', (unlinked as { id: number | null }).id)).toBeNull();
  });
});

describe('adjustmentColumns', () => {
  it('links the order when the adjustment has one', () => {
    const column = adjustmentColumns(i18n, 'en', () => 'USD').find(
      (item) => item.key === 'order_id',
    );
    const reference = column?.reference?.(adjustment(21));

    expect(reference).toEqual({ type: 'order', id: 21 });
    expect(entityCommands('order', reference?.id)).toEqual(['/orders', 21]);
  });

  /** A manual or goodwill adjustment has no order; the cell shows the dash. */
  it('builds no link when the adjustment has no order', () => {
    const column = adjustmentColumns(i18n, 'en', () => 'USD').find(
      (item) => item.key === 'order_id',
    );
    const reference = column?.reference?.(adjustment(null));

    expect(reference).toEqual({ type: 'order', id: null });
    expect(entityCommands('order', reference?.id)).toBeNull();
  });
});
