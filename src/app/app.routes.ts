import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { DASHBOARD_PERMISSIONS } from '@features/dashboard/dashboard.permissions';
import { MY_STORE_PERMISSIONS } from '@features/my-store/my-store.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { BANNER_PERMISSIONS } from '@features/banners/banners.permissions';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import {
  ATTRIBUTE_PERMISSIONS,
  PRODUCT_PERMISSIONS,
} from '@features/products/products.permissions';
import { PRODUCT_PRICE_PERMISSIONS } from '@features/product-prices/product-prices.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import {
  PAYMENT_GATEWAY_PERMISSIONS,
  PAYMENT_PERMISSIONS,
  REFUND_PERMISSIONS,
} from '@features/payments/payments.permissions';
import {
  PRICE_LIST_PERMISSIONS,
  USER_GROUP_PERMISSIONS,
} from '@features/price-lists/price-lists.permissions';
import {
  SHIPMENT_PERMISSIONS,
  SHIPPING_METHOD_PERMISSIONS,
  SHIPPING_RATE_PERMISSIONS,
  SHIPPING_ZONE_PERMISSIONS,
} from '@features/shipping/shipping.permissions';
import {
  SHIPPING_RATE_QUOTE_PERMISSIONS,
} from '@features/shipping-providers/shipping-providers.permissions';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';
import { PROMOTION_PERMISSIONS } from '@features/promotions/promotions.permissions';
import { FLASH_SALE_PERMISSIONS } from '@features/flash-sales/flash-sales.permissions';
import { RECOMMENDATION_PERMISSIONS } from '@features/recommendations/recommendations.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { AUDIT_LOG_PERMISSIONS } from '@features/audit-logs/audit-logs.permissions';
import { REFERENCE_DATA_ROUTE_PERMISSIONS } from '@features/reference-data/reference-data.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { STORE_SETTINGS_PERMISSIONS } from '@features/store-settings/store-settings.permissions';
import { FEATURE_POLICY_PERMISSIONS } from '@features/feature-policies/feature-policy.permissions';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '@features/search-query-log/search-query-log.permissions';
import { SUPPORT_TICKET_PERMISSIONS } from '@features/support-tickets/support-tickets.permissions';
import { WEBHOOK_PERMISSIONS } from '@features/webhooks/webhooks.permissions';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from '@features/cms/cms.permissions';
import { FAQ_CATEGORY_PERMISSIONS, FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import {
  PAYOUT_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
  SETTLEMENT_EXCEPTION_PERMISSIONS,
  SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS,
} from '@features/settlements/settlements.permissions';
import {
  GIFT_CARD_POLICY_PERMISSIONS,
} from '@features/gift-cards/gift-cards.permissions';

/**
 * Application routes.
 *
 * Two top-level branches: the unauthenticated `auth` area, and the shell that
 * every signed-in screen renders inside. Each feature is a lazy child of the
 * shell, gated by `permissionGuard` reading `data.permission`, and carries
 * `title` / `breadcrumb` i18n keys.
 *
 * Feature entries are added phase by phase alongside their nav entries. See
 * `tenant-dashboard-frontend-documentation/frontend-implementation-plan.md`.
 */
export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'fulfillment/orders/:id',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('@features/fulfillment/packing-page.component').then(m => m.PackingPageComponent),
        data: { permission: SHIPMENT_PERMISSIONS.show, title: 'packing.title', breadcrumb: 'packing.title' },
      },
      {
        path: 'discovery',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/discovery/discovery.component').then((m) => m.DiscoveryComponent),
        data: { permission: 'discovery.manage', title: 'nav.discovery', breadcrumb: 'nav.discovery' },
      },
      {
        path: 'cart-recovery',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/growth/cart-recovery/cart-recovery.component').then((module) => module.CartRecoveryComponent),
        data: { permission: 'cart-recovery.show', title: 'cartRecovery.title', breadcrumb: 'cartRecovery.title' },
      },
      {
        path: 'marketplace-operations/reconciliation/payment/:id',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/marketplace-operations/reconciliation-history.component').then(
            (m) => m.ReconciliationHistoryComponent,
          ),
        data: {
          permission: 'payment-reconciliation.show',
          reconciliationArea: 'payment',
          title: 'operations.finance.sourceHistory',
          breadcrumb: 'operations.finance.sourceHistory',
        },
      },
      {
        path: 'marketplace-operations/reconciliation/refund/:id',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/marketplace-operations/reconciliation-history.component').then(
            (m) => m.ReconciliationHistoryComponent,
          ),
        data: {
          permission: 'refund-reconciliation.show',
          reconciliationArea: 'refund',
          title: 'operations.finance.sourceHistory',
          breadcrumb: 'operations.finance.sourceHistory',
        },
      },
      {
        path: 'marketplace-operations',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('@features/marketplace-operations/operations.component').then(
            (m) => m.OperationsComponent,
          ),
        data: {
          permission: 'marketplace-operations.show',
          title: 'operations.title',
          breadcrumb: 'operations.title',
        },
      },
      {
        path: 'subscription',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/billing/billing.component').then((m) => m.BillingComponent),
        data: {
          permission: 'subscriptions.show',
          title: 'billing.title',
          breadcrumb: 'billing.title',
        },
      },

      {
        path: 'dashboard',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/dashboard/dashboard.component').then(
            (module) => module.DashboardComponent,
          ),
        data: {
          permission: DASHBOARD_PERMISSIONS.show,
          title: 'page.dashboard.title',
          breadcrumb: 'page.dashboard.title',
        },
      },
      {
        path: 'my-store',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/my-store/my-store.routes').then((module) => module.myStoreRoutes),
        data: {
          permission: MY_STORE_PERMISSIONS.show,
          title: 'myStore.title',
          breadcrumb: 'myStore.title',
        },
      },
      {
        path: 'tenant-branches',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-branches/tenant-branches.routes').then(
            (module) => module.tenantBranchesRoutes,
          ),
        data: {
          permission: TENANT_BRANCH_PERMISSIONS.show,
          title: 'tenantBranches.title',
          breadcrumb: 'tenantBranches.title',
        },
      },
      {
        path: 'tenant-roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-roles/tenant-roles.routes').then(
            (module) => module.tenantRolesRoutes,
          ),
        data: {
          permission: TENANT_ROLE_PERMISSIONS.show,
          title: 'tenantRoles.title',
          breadcrumb: 'tenantRoles.title',
        },
      },
      {
        path: 'tenant-admins',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/tenant-admins/tenant-admins.routes').then(
            (module) => module.tenantAdminsRoutes,
          ),
        data: {
          permission: TENANT_ADMIN_PERMISSIONS.show,
          title: 'tenantAdmins.title',
          breadcrumb: 'tenantAdmins.title',
        },
      },
      {
        path: 'products',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/products/products.routes').then((module) => module.productsRoutes),
        data: {
          permission: PRODUCT_PERMISSIONS.show,
          title: 'products.title',
          breadcrumb: 'products.title',
        },
      },
      {
        path: 'attributes',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/attributes/attributes.routes').then(
            (module) => module.attributesRoutes,
          ),
        data: {
          permission: ATTRIBUTE_PERMISSIONS.manage,
          title: 'attributes.title',
          breadcrumb: 'attributes.title',
        },
      },
      {
        path: 'users',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/users/users.routes').then((module) => module.usersRoutes),
        data: {
          permission: USERS_PERMISSIONS.show,
          title: 'users.title',
          breadcrumb: 'users.title',
        },
      },
      {
        path: 'orders',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/orders/orders.routes').then((module) => module.ordersRoutes),
        data: {
          permission: ORDER_PERMISSIONS.show,
          title: 'orders.title',
          breadcrumb: 'orders.title',
        },
      },
      {
        path: 'returns',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/returns/returns.routes').then((module) => module.returnsRoutes),
        data: {
          permission: RETURN_PERMISSIONS.show,
          title: 'returns.title',
          breadcrumb: 'returns.title',
        },
      },
      {
        path: 'payments',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/payments/payments.routes').then((module) => module.paymentsRoutes),
        data: {
          permission: PAYMENT_PERMISSIONS.show,
          title: 'payments.title',
          breadcrumb: 'payments.title',
        },
      },
      {
        path: 'payment-gateways',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/payments/payment-gateways.routes').then(
            (module) => module.paymentGatewaysRoutes,
          ),
        data: {
          permission: PAYMENT_GATEWAY_PERMISSIONS.show,
          title: 'paymentGateways.title',
          breadcrumb: 'paymentGateways.title',
        },
      },
      {
        path: 'refunds',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/payments/refunds.routes').then((module) => module.refundsRoutes),
        data: {
          permission: REFUND_PERMISSIONS.show,
          title: 'refunds.title',
          breadcrumb: 'refunds.title',
        },
      },
      {
        path: 'shipping-zones',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping/shipping-zones.routes').then(
            (module) => module.shippingZonesRoutes,
          ),
        data: {
          permission: SHIPPING_ZONE_PERMISSIONS.show,
          title: 'shippingZones.title',
          breadcrumb: 'shippingZones.title',
        },
      },
      {
        path: 'shipping-methods',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping/shipping-methods.routes').then(
            (module) => module.shippingMethodsRoutes,
          ),
        data: {
          permission: SHIPPING_METHOD_PERMISSIONS.show,
          title: 'shippingMethods.title',
          breadcrumb: 'shippingMethods.title',
        },
      },
      {
        path: 'shipping-rates',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping/shipping-rates.routes').then(
            (module) => module.shippingRatesRoutes,
          ),
        data: {
          permission: SHIPPING_RATE_PERMISSIONS.show,
          title: 'shippingRates.title',
          breadcrumb: 'shippingRates.title',
        },
      },
      {
        path: 'shipments',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping/shipments.routes').then((module) => module.shipmentsRoutes),
        data: {
          permission: SHIPMENT_PERMISSIONS.show,
          title: 'shipments.title',
          breadcrumb: 'shipments.title',
        },
      },
      {
        // No parent permission: connecting a provider and editing its
        // credentials carry different keys from reading the list, so a role may
        // hold one without the others.
        path: 'shipping-providers',
        loadChildren: () =>
          import('@features/shipping-providers/shipping-providers.routes').then(
            (module) => module.shippingProvidersRoutes,
          ),
        data: {
          title: 'shippingProviders.title',
          breadcrumb: 'shippingProviders.title',
        },
      },
      {
        path: 'coupons',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/coupons/coupons.routes').then((module) => module.couponsRoutes),
        data: {
          permission: COUPON_PERMISSIONS.show,
          title: 'coupons.title',
          breadcrumb: 'coupons.title',
        },
      },
      {
        path: 'promotions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/promotions/promotions.routes').then(
            (module) => module.promotionsRoutes,
          ),
        data: {
          permission: PROMOTION_PERMISSIONS.show,
          title: 'promotions.title',
          breadcrumb: 'promotions.title',
        },
      },
      {
        path: 'flash-sales',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/flash-sales/flash-sales.routes').then(
            (module) => module.flashSalesRoutes,
          ),
        data: {
          permission: FLASH_SALE_PERMISSIONS.show,
          title: 'flashSales.title',
          breadcrumb: 'flashSales.title',
        },
      },
      {
        path: 'recommendations',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/recommendations/recommendations.routes').then(
            (module) => module.recommendationsRoutes,
          ),
        data: {
          permission: RECOMMENDATION_PERMISSIONS.show,
          title: 'recommendations.title',
          breadcrumb: 'recommendations.title',
        },
      },
      {
        // No parent permission: the list, the issue form and the liability
        // report carry three different keys, so a role may hold one alone.
        path: 'gift-cards',
        loadChildren: () =>
          import('@features/gift-cards/gift-cards.routes').then((module) => module.giftCardsRoutes),
        data: {
          title: 'giftCards.title',
          breadcrumb: 'giftCards.title',
        },
      },
      {
        // No parent permission: the programme, tiers, accounts, the adjustment
        // queue and the reports carry five different keys, so a role may hold
        // one alone.
        path: 'loyalty',
        loadChildren: () =>
          import('@features/loyalty/loyalty.routes').then((module) => module.loyaltyRoutes),
        data: {
          title: 'loyalty.title',
          breadcrumb: 'loyalty.title',
        },
      },
      {
        // No parent permission: the list and detail are `commission.show`
        // while the tools page's capture panel is `commission.manage`.
        path: 'commissions',
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionsRoutes,
          ),
        data: {
          title: 'commissions.title',
          breadcrumb: 'commissions.title',
        },
      },
      {
        // A different key from the commissions themselves: `commission.manage`
        // gates the whole rule resource, reads included.
        path: 'commission-rules',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionRulesRoutes,
          ),
        data: {
          permission: COMMISSION_PERMISSIONS.manage,
          title: 'commissions.rules.title',
          breadcrumb: 'commissions.rules.title',
        },
      },
      {
        path: 'reviews',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.reviewsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.show,
          title: 'reviews.title',
          breadcrumb: 'reviews.title',
        },
      },
      {
        path: 'questions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.questionsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.show,
          title: 'reviews.questions.title',
          breadcrumb: 'reviews.questions.title',
        },
      },
      {
        path: 'review-settings',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.reviewSettingsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.settings,
          title: 'reviews.settings.title',
          breadcrumb: 'reviews.settings.title',
        },
      },
      {
        path: 'review-reminders',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/reviews/reminder-operations/reminder-operations.component').then(
            (module) => module.ReminderOperationsComponent,
          ),
        data: {
          permission: 'review-reminders.show',
          title: 'reviewReminders.title',
          breadcrumb: 'reviewReminders.title',
        },
      },
      {
        // No parent permission: the settings singleton and the home layout are
        // two independent keys.
        path: 'storefront',
        loadChildren: () =>
          import('@features/storefront/storefront.routes').then(
            (module) => module.storefrontRoutes,
          ),
        data: {
          title: 'storefront.title',
          breadcrumb: 'storefront.title',
        },
      },
      {
        // No parent permission: redirects, meta and settings are three
        // independent keys, so a role may hold exactly one.
        path: 'seo',
        loadChildren: () => import('@features/seo/seo.routes').then((module) => module.seoRoutes),
        data: {
          title: 'seo.title',
          breadcrumb: 'seo.title',
        },
      },
      {
        path: 'cms/pages',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/cms/cms.routes').then((module) => module.cmsPagesRoutes),
        data: {
          permission: CMS_PAGE_PERMISSIONS.show,
          title: 'cmsPages.title',
          breadcrumb: 'cmsPages.title',
        },
      },
      {
        path: 'cms/content-blocks',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/cms/cms.routes').then((module) => module.contentBlocksRoutes),
        data: {
          permission: CONTENT_BLOCK_PERMISSIONS.show,
          title: 'contentBlocks.title',
          breadcrumb: 'contentBlocks.title',
        },
      },
      {
        path: 'cms/navigation-menus',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/cms/cms.routes').then((module) => module.navigationMenusRoutes),
        data: {
          permission: NAVIGATION_MENU_PERMISSIONS.show,
          title: 'navigationMenus.title',
          breadcrumb: 'navigationMenus.title',
        },
      },
      {
        path: 'faqs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/faqs/faqs.routes').then((module) => module.faqsRoutes),
        data: {
          permission: FAQ_PERMISSIONS.show,
          title: 'faqs.title',
          breadcrumb: 'faqs.title',
        },
      },
      {
        path: 'faq-categories',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/faqs/faqs.routes').then((module) => module.faqCategoriesRoutes),
        data: {
          permission: FAQ_CATEGORY_PERMISSIONS.show,
          title: 'faqCategories.title',
          breadcrumb: 'faqCategories.title',
        },
      },
      {
        path: 'settlements',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then(
            (module) => module.settlementsRoutes,
          ),
        data: {
          permission: SETTLEMENT_PERMISSIONS.show,
          title: 'settlements.title',
          breadcrumb: 'settlements.title',
        },
      },
      {
        path: 'settlement-payment-evidence',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/settlements/pages/payment-evidence/payment-evidence.component').then((module) => module.PaymentEvidenceComponent),
        data: { permission: SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS.show, title: 'settlements.paymentEvidence.title', breadcrumb: 'settlements.paymentEvidence.title' },
      },
      {
        path: 'settlement-exceptions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then(
            (module) => module.settlementExceptionsRoutes,
          ),
        data: {
          permission: SETTLEMENT_EXCEPTION_PERMISSIONS.show,
          title: 'settlements.exceptions.title',
          breadcrumb: 'settlements.exceptions.title',
        },
      },
      {
        path: 'payouts',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then((module) => module.payoutsRoutes),
        data: {
          permission: PAYOUT_PERMISSIONS.show,
          title: 'settlements.payouts.title',
          breadcrumb: 'settlements.payouts.title',
        },
      },
      {
        // No parent permission: reading is `settlement-settings.show` while
        // the form is `settlement-settings.update`.
        path: 'settlement-settings',
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then(
            (module) => module.settlementSettingsRoutes,
          ),
        data: {
          title: 'settlements.settings.title',
          breadcrumb: 'settlements.settings.title',
        },
      },
      {
        path: 'commission-adjustments',
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionAdjustmentsRoutes,
          ),
        data: {
          title: 'commissions.adjustments.title',
          breadcrumb: 'commissions.adjustments.title',
        },
      },
      {
        // No parent permission: accounts, the adjustment queue, cases and the
        // reports carry four different keys, so a role may hold one alone.
        path: 'wallet',
        loadChildren: () =>
          import('@features/wallet/wallet.routes').then((module) => module.walletRoutes),
        data: {
          title: 'wallet.title',
          breadcrumb: 'wallet.title',
        },
      },
      {
        path: 'gift-card-policies',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/gift-cards/gift-card-policies.routes').then(
            (module) => module.giftCardPoliciesRoutes,
          ),
        data: {
          permission: GIFT_CARD_POLICY_PERMISSIONS.show,
          title: 'giftCardPolicies.title',
          breadcrumb: 'giftCardPolicies.title',
        },
      },
      {
        path: 'shipping-rate-quotes',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping-providers/shipping-rate-quotes.routes').then(
            (module) => module.shippingRateQuotesRoutes,
          ),
        data: {
          permission: SHIPPING_RATE_QUOTE_PERMISSIONS.show,
          title: 'shippingRateQuotes.title',
          breadcrumb: 'shippingRateQuotes.title',
        },
      },
      {
        // No parent permission: invoices, credit notes and settings carry three
        // different keys, so a role may hold one without the others.
        path: 'invoices',
        loadChildren: () =>
          import('@features/invoices/invoices.routes').then((module) => module.invoicesRoutes),
        data: {
          title: 'invoices.title',
          breadcrumb: 'invoices.title',
        },
      },
      {
        // No permission on the parent: payout accounts carry their own key, so
        // a finance role may reach that child without `tenant-vendors.show`.
        path: 'tenant-vendors',
        loadChildren: () =>
          import('@features/tenant-vendors/tenant-vendors.routes').then(
            (module) => module.tenantVendorsRoutes,
          ),
        data: {
          title: 'tenantVendors.title',
          breadcrumb: 'tenantVendors.title',
        },
      },
      {
        path: 'product-prices',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/product-prices/product-prices.routes').then(
            (module) => module.productPricesRoutes,
          ),
        data: {
          permission: PRODUCT_PRICE_PERMISSIONS.show,
          title: 'productPrices.title',
          breadcrumb: 'productPrices.title',
        },
      },
      {
        path: 'price-lists',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/price-lists/price-lists.routes').then(
            (module) => module.priceListsRoutes,
          ),
        data: {
          permission: PRICE_LIST_PERMISSIONS.show,
          title: 'priceLists.title',
          breadcrumb: 'priceLists.title',
        },
      },
      {
        path: 'user-groups',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/user-groups/user-groups.routes').then(
            (module) => module.userGroupsRoutes,
          ),
        data: {
          permission: USER_GROUP_PERMISSIONS.show,
          title: 'userGroups.title',
          breadcrumb: 'userGroups.title',
        },
      },
      {
        // No permission on the parent: the four inventory sections have four
        // separate keys, so each child guards itself and `/inventory` redirects
        // to the first one the role can open.
        path: 'inventory',
        loadChildren: () =>
          import('@features/inventory/inventory.routes').then((module) => module.inventoryRoutes),
        data: {
          title: 'inventory.title',
          breadcrumb: 'inventory.title',
        },
      },
      {
        path: 'categories',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/categories/categories.routes').then(
            (module) => module.categoriesRoutes,
          ),
        data: {
          permission: CATEGORY_PERMISSIONS.show,
          title: 'categories.title',
          breadcrumb: 'categories.title',
        },
      },
      {
        path: 'brands',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/brands/brands.routes').then((module) => module.brandsRoutes),
        data: {
          permission: BRAND_PERMISSIONS.show,
          title: 'brands.title',
          breadcrumb: 'brands.title',
        },
      },
      {
        path: 'taxes',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/taxes/taxes.routes').then((module) => module.taxRoutes),
        data: {
          permission: TAX_PERMISSIONS.show,
          title: 'taxes.title',
          breadcrumb: 'taxes.title',
        },
      },
      {
        path: 'banners',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/banners/banners.routes').then((module) => module.bannersRoutes),
        data: {
          permission: BANNER_PERMISSIONS.show,
          title: 'banners.title',
          breadcrumb: 'banners.title',
        },
      },
      {
        path: 'support-tickets',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/support-tickets/support-tickets.routes').then(
            (module) => module.supportTicketsRoutes,
          ),
        data: {
          permission: SUPPORT_TICKET_PERMISSIONS.show,
          title: 'supportTickets.title',
          breadcrumb: 'supportTickets.title',
        },
      },
      {
        path: 'webhooks',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/webhooks/webhooks.routes').then((module) => module.webhooksRoutes),
        data: {
          permission: WEBHOOK_PERMISSIONS.show,
          title: 'webhooks.title',
          breadcrumb: 'webhooks.title',
        },
      },
      {
        path: 'audit-logs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/audit-logs/audit-logs.routes').then((module) => module.auditLogsRoutes),
        data: {
          permission: AUDIT_LOG_PERMISSIONS.show,
          title: 'auditLogs.title',
          breadcrumb: 'auditLogs.title',
        },
      },
      {
        path: 'search-query-log',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/search-query-log/search-query-log.routes').then(
            (module) => module.searchQueryLogRoutes,
          ),
        data: {
          permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
          title: 'searchQueryLog.title',
          breadcrumb: 'searchQueryLog.title',
        },
      },
      {
        // No `canMatch`: notifications carry no permission keys on this guard.
        path: 'notifications',
        loadChildren: () =>
          import('@features/notifications/notifications.routes').then(
            (module) => module.notificationsRoutes,
          ),
        data: {
          title: 'notifications.title',
          breadcrumb: 'notifications.title',
        },
      },
      {
        path: 'feature-policies',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('@features/feature-policies/feature-policies.component').then(
            (module) => module.FeaturePoliciesComponent,
          ),
        data: {
          permission: FEATURE_POLICY_PERMISSIONS.manage,
          title: 'featurePolicies.title',
          breadcrumb: 'featurePolicies.title',
        },
      },
      {
        path: 'settings-overview',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/settings-overview/settings-overview.component').then((module) => module.SettingsOverviewComponent),
        data: {
          permission: SETTINGS_OVERVIEW_PERMISSIONS,
          title: 'settingsOverview.title',
          breadcrumb: 'settingsOverview.title',
        },
      },
      {
        path: 'settings',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/store-settings/store-settings.routes').then(
            (module) => module.storeSettingsRoutes,
          ),
        data: {
          permission: STORE_SETTINGS_PERMISSIONS.show,
          title: 'storeSettings.title',
          breadcrumb: 'storeSettings.title',
        },
      },
      {
        path: 'reports',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reports/reports.routes').then((module) => module.reportsRoutes),
        data: {
          permission: REPORT_PERMISSIONS.show,
          title: 'reports.title',
          breadcrumb: 'reports.title',
        },
      },
      {
        path: 'reference-data',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reference-data/reference-data.routes').then(
            (module) => module.referenceDataRoutes,
          ),
        data: {
          permission: REFERENCE_DATA_ROUTE_PERMISSIONS,
          title: 'referenceData.title',
          breadcrumb: 'referenceData.title',
        },
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
        data: { title: 'profile.title', breadcrumb: 'profile.title' },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
      // Both error pages render inside the shell, so a denied or mistyped URL
      // keeps the sidebar and header: the reader can go somewhere else without
      // first finding the one "back to dashboard" button. `permissionGuard`
      // redirects to `/forbidden`, which resolves here through the shell's
      // empty-path prefix.
      {
        path: 'forbidden',
        loadComponent: () =>
          import('@features/forbidden/forbidden.component').then(
            (module) => module.ForbiddenComponent,
          ),
        data: { title: 'errors.forbidden.title', breadcrumb: 'errors.forbidden.title' },
      },
      {
        path: '**',
        loadComponent: () =>
          import('@features/not-found/not-found.component').then(
            (module) => module.NotFoundComponent,
          ),
        data: { title: 'errors.notFound.title', breadcrumb: 'errors.notFound.title' },
      },
    ],
  },
  // Reached only when the shell did not match, which `authGuard` turns into a
  // login redirect; it remains as the last line for any URL the shell declines.
  // With no chrome around it the page owns the viewport.
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title', fullscreen: true },
  },
];
