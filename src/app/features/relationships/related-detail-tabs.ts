import { EntityType } from '@shared/utils/entity-destinations';
import { RelatedListTab } from '@shared/utils/related-list';
import {
  SHIPMENT_FILTER_SPEC,
  SHIPPING_METHOD_FILTER_SPEC,
  SHIPPING_RATE_FILTER_SPEC,
} from '@features/shipping/models/shipping-filters.model';
import {
  SHIPMENT_PERMISSIONS,
  SHIPPING_METHOD_PERMISSIONS,
  SHIPPING_RATE_PERMISSIONS,
} from '@features/shipping/shipping.permissions';
import { ORDER_FILTER_SPEC } from '@features/orders/models/order-filters.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import {
  PAYMENT_FILTER_SPEC,
  REFUND_FILTER_SPEC,
} from '@features/payments/models/payment-filters.model';
import { PAYMENT_PERMISSIONS, REFUND_PERMISSIONS } from '@features/payments/payments.permissions';
import { RETURN_FILTER_SPEC } from '@features/returns/models/return-filters.model';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import {
  QUESTION_FILTER_SPEC,
  REVIEW_FILTER_SPEC,
} from '@features/reviews/models/review-filters.model';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { PRODUCT_FILTER_SPEC } from '@features/products/models/product-filters.model';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { CATEGORY_FILTER_SPEC } from '@features/categories/models/category-filters.model';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { TENANT_ADMIN_FILTER_SPEC } from '@features/tenant-admins/models/tenant-admin-filters.model';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { FAQ_FILTER_SPEC } from '@features/faqs/models/faq-filters.model';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { CREDIT_NOTE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { CREDIT_NOTE_FILTER_SPEC } from '@features/invoices/models/invoice-filters.model';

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

    // `userId` is a documented relationship-scope key on `OrderFilters`,
    // `ReturnFilters`, `ReviewFilters` and `QuestionFilters` — verified
    // against `OrderFilter`, `ReturnRequestFilter` and the review/question
    // `ModelFilter`s. `payments`/`refunds` carry no `userId` on this guard
    // (`PaymentFilters`/`RefundFilters` expose only `orderId`), so a
    // customer's payment history is reachable one hop down, through Orders.
    case 'user':
      return [
        {
          id: 'orders',
          labelKey: 'orders.title',
          icon: 'ri-list-check',
          permission: ORDER_PERMISSIONS.show,
          scope: { userId: id },
          filters: ORDER_FILTER_SPEC,
          load: () =>
            import('@features/orders/pages/order-list/order-list.component').then(
              (module) => module.OrderListComponent,
            ),
        },
        {
          id: 'returns',
          labelKey: 'returns.title',
          icon: 'ri-arrow-go-back-line',
          permission: RETURN_PERMISSIONS.show,
          scope: { userId: id },
          filters: RETURN_FILTER_SPEC,
          load: () =>
            import('@features/returns/pages/return-list/return-list.component').then(
              (module) => module.ReturnListComponent,
            ),
        },
        {
          id: 'reviews',
          labelKey: 'reviews.title',
          icon: 'ri-chat-quote-line',
          permission: REVIEW_PERMISSIONS.show,
          scope: { userId: id },
          filters: REVIEW_FILTER_SPEC,
          load: () =>
            import('@features/reviews/pages/review-list/review-list.component').then(
              (module) => module.ReviewListComponent,
            ),
        },
        {
          id: 'questions',
          labelKey: 'reviews.questions.title',
          icon: 'ri-question-answer-line',
          permission: REVIEW_PERMISSIONS.show,
          scope: { userId: id },
          filters: QUESTION_FILTER_SPEC,
          load: () =>
            import('@features/reviews/pages/question-list/question-list.component').then(
              (module) => module.QuestionListComponent,
            ),
        },
      ];

    case 'order':
      return [
        {
          id: 'payments',
          labelKey: 'payments.title',
          icon: 'ri-bank-card-line',
          permission: PAYMENT_PERMISSIONS.show,
          scope: { orderId: id },
          filters: PAYMENT_FILTER_SPEC,
          load: () =>
            import('@features/payments/pages/payment-list/payment-list.component').then(
              (module) => module.PaymentListComponent,
            ),
        },
        {
          id: 'refunds',
          labelKey: 'refunds.title',
          icon: 'ri-refund-2-line',
          permission: REFUND_PERMISSIONS.show,
          scope: { orderId: id },
          filters: REFUND_FILTER_SPEC,
          load: () =>
            import('@features/payments/pages/refund-list/refund-list.component').then(
              (module) => module.RefundListComponent,
            ),
        },
        {
          id: 'returns',
          labelKey: 'returns.title',
          icon: 'ri-arrow-go-back-line',
          permission: RETURN_PERMISSIONS.show,
          scope: { orderId: id },
          filters: RETURN_FILTER_SPEC,
          load: () =>
            import('@features/returns/pages/return-list/return-list.component').then(
              (module) => module.ReturnListComponent,
            ),
        },
        {
          id: 'shipments',
          labelKey: 'shipments.title',
          icon: 'ri-truck-line',
          permission: SHIPMENT_PERMISSIONS.show,
          scope: { orderId: id },
          filters: SHIPMENT_FILTER_SPEC,
          load: () =>
            import('@features/shipping/pages/shipment-list/shipment-list.component').then(
              (module) => module.ShipmentListComponent,
            ),
        },
        {
          id: 'credit-notes',
          labelKey: 'creditNotes.title',
          icon: 'ri-file-reduce-line',
          permission: CREDIT_NOTE_PERMISSIONS.show,
          scope: { orderId: id },
          filters: CREDIT_NOTE_FILTER_SPEC,
          load: () =>
            import('@features/invoices/pages/credit-note-list/credit-note-list.component').then(
              (module) => module.CreditNoteListComponent,
            ),
        },
      ];

    // `productId` is a relationship-scope key on `ReviewFilters` and
    // `QuestionFilters` — verified against the review/question `ModelFilter`s.
    // No Orders tab: `OrderFilter` implements no `productId()` on this guard.
    // No inventory tab either: `InventoryBalanceFilters` exposes only
    // `variantId`, not a product-level id, so a per-product balances list
    // would need to fan out across variants rather than filter directly.
    case 'product':
      return [
        {
          id: 'reviews',
          labelKey: 'reviews.title',
          icon: 'ri-chat-quote-line',
          permission: REVIEW_PERMISSIONS.show,
          scope: { productId: id },
          filters: REVIEW_FILTER_SPEC,
          load: () =>
            import('@features/reviews/pages/review-list/review-list.component').then(
              (module) => module.ReviewListComponent,
            ),
        },
        {
          id: 'questions',
          labelKey: 'reviews.questions.title',
          icon: 'ri-question-answer-line',
          permission: REVIEW_PERMISSIONS.show,
          scope: { productId: id },
          filters: QUESTION_FILTER_SPEC,
          load: () =>
            import('@features/reviews/pages/question-list/question-list.component').then(
              (module) => module.QuestionListComponent,
            ),
        },
      ];

    // `brandId` is whitelisted by `ProductController::indexFilters()` and
    // implemented by `ProductFilter`.
    case 'brand':
      return [
        {
          id: 'products',
          labelKey: 'products.title',
          icon: 'ri-shopping-bag-3-line',
          permission: PRODUCT_PERMISSIONS.show,
          scope: { brandId: id },
          filters: PRODUCT_FILTER_SPEC,
          load: () =>
            import('@features/products/pages/product-list/product-list.component').then(
              (module) => module.ProductListComponent,
            ),
        },
      ];

    // `categoryId` on `ProductFilter`, `parentId` on `CategoryFilter` — both
    // whitelisted by their controllers' `indexFilters()`.
    case 'category':
      return [
        {
          id: 'children',
          labelKey: 'relationships.children',
          icon: 'ri-node-tree',
          permission: CATEGORY_PERMISSIONS.show,
          scope: { parentId: id },
          filters: CATEGORY_FILTER_SPEC,
          load: () =>
            import('@features/categories/pages/category-list/category-list.component').then(
              (module) => module.CategoryListComponent,
            ),
        },
        {
          id: 'products',
          labelKey: 'products.title',
          icon: 'ri-shopping-bag-3-line',
          permission: PRODUCT_PERMISSIONS.show,
          scope: { categoryId: id },
          filters: PRODUCT_FILTER_SPEC,
          load: () =>
            import('@features/products/pages/product-list/product-list.component').then(
              (module) => module.ProductListComponent,
            ),
        },
      ];

    // `roleId` is whitelisted by `TenantAdminController::indexFilters()` and
    // implemented by `TenantAdminFilter`.
    case 'tenant-role':
      return [
        {
          id: 'tenant-admins',
          labelKey: 'tenantAdmins.title',
          icon: 'ri-user-star-line',
          permission: TENANT_ADMIN_PERMISSIONS.show,
          scope: { roleId: id },
          filters: TENANT_ADMIN_FILTER_SPEC,
          load: () =>
            import('@features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component').then(
              (module) => module.TenantAdminListComponent,
            ),
        },
      ];

    // `faqCategoryId` is implemented by `FaqFilter` and whitelisted by
    // `Tenant\FaqController::indexFilters()`. It is the only relationship among
    // the five CMS/FAQ resources with a verified parent filter — nothing in any
    // module accepts a `cmsPageId`, `contentBlockId` or `navigationMenuId`, so
    // those detail screens deliberately carry no related tab.
    case 'faq-category':
      return [
        {
          id: 'faqs',
          labelKey: 'faqs.title',
          icon: 'ri-question-answer-line',
          permission: FAQ_PERMISSIONS.show,
          scope: { faqCategoryId: id },
          filters: FAQ_FILTER_SPEC,
          load: () =>
            import('@features/faqs/pages/faq-list/faq-list.component').then(
              (module) => module.FaqListComponent,
            ),
        },
      ];

    default:
      return NO_TABS;
  }
}
