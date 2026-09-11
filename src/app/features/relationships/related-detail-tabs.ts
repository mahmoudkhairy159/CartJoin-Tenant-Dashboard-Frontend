import { EntityType } from '@shared/utils/entity-destinations';
import { RelatedListTab } from '@shared/utils/related-list';
import {
  SHIPPING_METHOD_FILTER_SPEC,
  SHIPPING_RATE_FILTER_SPEC,
} from '@features/shipping/models/shipping-filters.model';
import {
  SHIPPING_METHOD_PERMISSIONS,
  SHIPPING_RATE_PERMISSIONS,
} from '@features/shipping/shipping.permissions';

const NO_TABS: readonly RelatedListTab[] = Object.freeze([]);

/**
 * The registry of reusable "related records" tabs on a record's detail page.
 *
 * A detail page renders `app-detail-tabs` starting with Overview, then one lazy
 * table tab per related resource. Each tab reuses the related resource's own
 * canonical list component — its server paging, filters, actions, empty/error
 * states and export — scoped by an immutable `RELATED_LIST_SCOPE`.
 *
 * **Entries are added as their two halves land.** A tab may only be registered
 * once BOTH sides exist: the child feature is implemented here, and its list
 * endpoint accepts the parent filter, verified in the backend module's filter
 * class and controller whitelist rather than assumed. A relationship the API
 * cannot express is an open question in the implementation plan — never an
 * unfiltered table or a guessed query parameter.
 *
 * Bespoke tabs that are not a plain filtered list (a tenant's working hours, a
 * product's variants or images) stay in their host component; only reusable
 * parent-to-child lists belong here.
 *
 * Note the tenant-surface constraint: `tenantId` is never a scope key. The
 * acting tenant comes from the JWT, so every list is already tenant-scoped and
 * passing the id would be both redundant and rejected.
 */
export function relatedDetailTabs(
  type: EntityType,
  id: number | null | undefined,
): readonly RelatedListTab[] {
  if (!id || !Number.isSafeInteger(id) || id < 1) {
    return NO_TABS;
  }

  switch (type) {
    // `shippingZoneId` is whitelisted by `ShippingMethodController::index` and
    // implemented by `ShippingMethodFilter` — both halves verified, so the tab
    // is a real server-side scope rather than an unfiltered table.
    case 'shipping-zone':
      return [
        {
          id: 'methods',
          labelKey: 'shippingMethods.title',
          icon: 'ri-truck-line',
          permission: SHIPPING_METHOD_PERMISSIONS.show,
          scope: { shippingZoneId: id },
          filters: SHIPPING_METHOD_FILTER_SPEC,
          load: () =>
            import('@features/shipping/pages/shipping-method-list/shipping-method-list.component').then(
              (module) => module.ShippingMethodListComponent,
            ),
        },
      ];

    // Likewise `shippingMethodId` on `ShippingRateController::index`.
    case 'shipping-method':
      return [
        {
          id: 'rates',
          labelKey: 'shippingRates.title',
          icon: 'ri-price-tag-3-line',
          permission: SHIPPING_RATE_PERMISSIONS.show,
          scope: { shippingMethodId: id },
          filters: SHIPPING_RATE_FILTER_SPEC,
          load: () =>
            import('@features/shipping/pages/shipping-rate-list/shipping-rate-list.component').then(
              (module) => module.ShippingRateListComponent,
            ),
        },
      ];

    default:
      return NO_TABS;
  }
}
