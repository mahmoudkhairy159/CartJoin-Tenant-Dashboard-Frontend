import { NavItem } from '@core/models/nav-item.model';
import { NOTIFICATION_CAMPAIGN_PERMISSIONS } from '@features/notifications/notification-campaigns.permissions';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { MY_STORE_PERMISSIONS } from '@features/my-store/my-store.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TENANT_ROLE_PERMISSIONS } from '@features/tenant-roles/tenant-roles.permissions';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import {
  PAYMENT_GATEWAY_PERMISSIONS,
  PAYMENT_PERMISSIONS,
  REFUND_PERMISSIONS,
} from '@features/payments/payments.permissions';
import {
  CREDIT_NOTE_PERMISSIONS,
  INVOICE_PERMISSIONS,
  INVOICE_SEQUENCE_PERMISSIONS,
  INVOICE_SETTINGS_PERMISSIONS,
} from '@features/invoices/invoices.permissions';
import {
  TENANT_VENDOR_PERMISSIONS,
  VENDOR_ADDRESS_PERMISSIONS,
  VENDOR_PAYOUT_ACCOUNT_PERMISSIONS,
} from '@features/tenant-vendors/tenant-vendors.permissions';
import { PRODUCT_PRICE_PERMISSIONS } from '@features/product-prices/product-prices.permissions';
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
  SHIPPING_PROVIDER_PERMISSIONS,
  SHIPPING_RATE_QUOTE_PERMISSIONS,
} from '@features/shipping-providers/shipping-providers.permissions';
import { COUPON_PERMISSIONS } from '@features/coupons/coupons.permissions';
import { PROMOTION_PERMISSIONS } from '@features/promotions/promotions.permissions';
import { FLASH_SALE_PERMISSIONS } from '@features/flash-sales/flash-sales.permissions';
import { RECOMMENDATION_PERMISSIONS } from '@features/recommendations/recommendations.permissions';
import {
  GIFT_CARD_PERMISSIONS,
  GIFT_CARD_POLICY_PERMISSIONS,
} from '@features/gift-cards/gift-cards.permissions';
import { LOYALTY_PERMISSIONS } from '@features/loyalty/loyalty.permissions';
import { WALLET_PERMISSIONS } from '@features/wallet/wallet.permissions';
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
import { SEO_PERMISSIONS, SEO_SETTINGS_ROUTE_PERMISSIONS } from '@features/seo/seo.permissions';
import { STOREFRONT_PERMISSIONS } from '@features/storefront/storefront.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import {
  PAYOUT_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
  SETTLEMENT_EXCEPTION_PERMISSIONS,
  SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS,
  SETTLEMENT_SETTING_PERMISSIONS,
} from '@features/settlements/settlements.permissions';
import { BANNER_PERMISSIONS } from '@features/banners/banners.permissions';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import { TAX_PERMISSIONS } from '@features/taxes/taxes.permissions';
import {
  ATTRIBUTE_PERMISSIONS,
  PRODUCT_PERMISSIONS,
} from '@features/products/products.permissions';

/**
 * The single source of the sidebar, the header's apps launcher, and nav search.
 *
 * Labels are i18n keys, icons are Remix (`ri-*`), and every `permission` is a
 * key from the generated tenant `PermissionKey` union — `NavItem` types the
 * field, so an invented or admin-surface key fails to compile. Keys come from
 * each feature's own `*.permissions.ts`, never as literals.
 *
 * ## Shape
 *
 * Two Tagus `.sub-title` sections, twelve top-level entries, and **at most
 * three levels of nav item** (group › sub-group › page) — the depth Tagus's
 * own "Multi Level Menu" demo renders, and the depth `SidebarComponent`'s
 * recursive template supports. Collapsed, the whole store fits on one screen
 * without scrolling; expanded, no single panel exceeds six rows.
 *
 * The grouping follows how a store is *run*, not how the backend is
 * partitioned into modules:
 *
 * - **Catalog / Sales / Shipping / Customers / Marketing / Marketplace /
 *   Content / Insights** — the daily operating surface, ordered along the
 *   lifecycle of a sale: what you sell, what was bought, how it ships, who
 *   bought it, how you attract them, who else sells on the store, what the
 *   storefront says, and how it all performed.
 * - **Store** (second section) — configuration an operator visits rarely:
 *   the store record itself, the people with access, and system plumbing.
 *
 * Sub-groups exist where a resource family carries several sibling
 * resources with **separate permission keys** (Payments/Refunds/Gateways,
 * Zones/Methods/Rates, Loyalty, Wallet…). Because `SidebarComponent` drops a
 * group whose every descendant is denied, a role holding one key sees one
 * row, not an empty accordion.
 *
 * An entry is only added once its route actually resolves, so the sidebar
 * never offers a link that dead-ends.
 */
const MAIN_SECTION = 'nav.sections.main';
const STORE_SECTION = 'nav.sections.store';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
    section: MAIN_SECTION,
  },

  // ── What the store sells ────────────────────────────────────────────────
  {
    label: 'nav.catalog',
    icon: 'ri-shopping-bag-3-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.products',
        icon: 'ri-shopping-bag-3-line',
        children: [
          {
            label: 'nav.allProducts',
            icon: 'ri-shopping-bag-3-line',
            route: '/products',
            permission: PRODUCT_PERMISSIONS.show,
          },
          {
            label: 'nav.categories',
            icon: 'ri-price-tag-3-line',
            route: '/categories',
            permission: CATEGORY_PERMISSIONS.show,
          },
          {
            label: 'nav.brands',
            icon: 'ri-copyright-line',
            route: '/brands',
            permission: BRAND_PERMISSIONS.show,
          },
          {
            label: 'nav.attributes',
            icon: 'ri-list-settings-line',
            route: '/attributes',
            permission: ATTRIBUTE_PERMISSIONS.manage,
          },
        ],
      },
      {
        // Pricing sits apart from the product record: a price rule is about
        // what a variant costs, not about what it is, and each resource here
        // carries its own permission key.
        label: 'nav.pricing',
        icon: 'ri-price-tag-2-line',
        children: [
          {
            label: 'nav.productPrices',
            icon: 'ri-price-tag-2-line',
            route: '/product-prices',
            permission: PRODUCT_PRICE_PERMISSIONS.show,
          },
          {
            label: 'nav.priceLists',
            icon: 'ri-list-check-2',
            route: '/price-lists',
            permission: PRICE_LIST_PERMISSIONS.show,
          },
          {
            label: 'nav.taxes',
            icon: 'ri-percent-line',
            route: '/taxes',
            permission: TAX_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.inventory',
        icon: 'ri-stack-line',
        children: [
          {
            label: 'nav.inventoryBalances',
            icon: 'ri-stack-line',
            route: '/inventory/balances',
            permission: INVENTORY_PERMISSIONS.balances.show,
          },
          {
            label: 'nav.inventoryLocations',
            icon: 'ri-map-pin-line',
            route: '/inventory/locations',
            permission: INVENTORY_PERMISSIONS.locations.show,
          },
          {
            label: 'nav.inventoryAdjustments',
            icon: 'ri-edit-2-line',
            route: '/inventory/adjustments',
            permission: INVENTORY_PERMISSIONS.adjustments.show,
          },
          {
            label: 'nav.inventoryMovements',
            icon: 'ri-arrow-left-right-line',
            route: '/inventory/movements',
            permission: INVENTORY_PERMISSIONS.movements.show,
          },
        ],
      },
    ],
  },

  // ── What was bought ─────────────────────────────────────────────────────
  {
    label: 'nav.sales',
    icon: 'ri-shopping-cart-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.orders',
        icon: 'ri-shopping-cart-2-line',
        route: '/orders',
        permission: ORDER_PERMISSIONS.show,
      },
      {
        label: 'nav.returns',
        icon: 'ri-arrow-go-back-line',
        route: '/returns',
        permission: RETURN_PERMISSIONS.show,
      },
      {
        label: 'nav.payments',
        icon: 'ri-bank-card-2-line',
        children: [
          {
            label: 'nav.paymentsReceived',
            icon: 'ri-bank-card-2-line',
            route: '/payments',
            permission: PAYMENT_PERMISSIONS.show,
          },
          {
            label: 'nav.refunds',
            icon: 'ri-refund-2-line',
            route: '/refunds',
            permission: REFUND_PERMISSIONS.show,
          },
          {
            label: 'nav.paymentGateways',
            icon: 'ri-secure-payment-line',
            route: '/payment-gateways',
            permission: PAYMENT_GATEWAY_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.invoicing',
        icon: 'ri-file-list-3-line',
        children: [
          {
            label: 'nav.invoices',
            icon: 'ri-file-list-3-line',
            route: '/invoices',
            permission: INVOICE_PERMISSIONS.show,
          },
          {
            label: 'nav.creditNotes',
            icon: 'ri-file-reduce-line',
            route: '/invoices/credit-notes',
            permission: CREDIT_NOTE_PERMISSIONS.show,
          },
          {
            label: 'invoices.sequences.title',
            icon: 'ri-list-ordered',
            route: '/invoices/sequences',
            permission: INVOICE_SEQUENCE_PERMISSIONS.show,
          },
          {
            label: 'nav.invoiceSettings',
            icon: 'ri-settings-3-line',
            route: '/invoices/settings',
            permission: INVOICE_SETTINGS_PERMISSIONS.manage,
          },
        ],
      },
    ],
  },

  // ── How it reaches the customer ─────────────────────────────────────────
  {
    label: 'nav.shipping',
    icon: 'ri-truck-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.shipments',
        icon: 'ri-truck-line',
        route: '/shipments',
        permission: SHIPMENT_PERMISSIONS.show,
      },
      {
        label: 'nav.zonesAndRates',
        icon: 'ri-map-2-line',
        children: [
          {
            label: 'nav.shippingZones',
            icon: 'ri-map-2-line',
            route: '/shipping-zones',
            permission: SHIPPING_ZONE_PERMISSIONS.show,
          },
          {
            label: 'nav.shippingMethods',
            icon: 'ri-route-line',
            route: '/shipping-methods',
            permission: SHIPPING_METHOD_PERMISSIONS.show,
          },
          {
            label: 'nav.shippingRates',
            icon: 'ri-price-tag-3-line',
            route: '/shipping-rates',
            permission: SHIPPING_RATE_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.carriers',
        icon: 'ri-plug-line',
        children: [
          {
            label: 'nav.shippingProviders',
            icon: 'ri-plug-line',
            route: '/shipping-providers',
            permission: SHIPPING_PROVIDER_PERMISSIONS.show,
          },
          {
            label: 'codRemittances.title',
            icon: 'ri-bank-card-line',
            route: '/shipping-providers/cod-remittances',
            permission: SHIPPING_PROVIDER_PERMISSIONS.reconcileCod,
          },
          {
            label: 'nav.shippingRateQuotes',
            icon: 'ri-money-dollar-circle-line',
            route: '/shipping-rate-quotes',
            permission: SHIPPING_RATE_QUOTE_PERMISSIONS.show,
          },
        ],
      },
    ],
  },

  // ── Who buys, and what they are owed ────────────────────────────────────
  {
    label: 'nav.customers',
    icon: 'ri-user-3-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.allCustomers',
        icon: 'ri-user-3-line',
        route: '/users',
        permission: USERS_PERMISSIONS.show,
      },
      {
        label: 'nav.userGroups',
        icon: 'ri-group-line',
        route: '/user-groups',
        permission: USER_GROUP_PERMISSIONS.show,
      },
      {
        label: 'nav.supportTickets',
        icon: 'ri-customer-service-2-line',
        route: '/support-tickets',
        permission: SUPPORT_TICKET_PERMISSIONS.show,
      },
      {
        label: 'nav.reviewsAndQuestions',
        icon: 'ri-star-line',
        children: [
          {
            label: 'nav.reviews',
            icon: 'ri-star-line',
            route: '/reviews',
            permission: REVIEW_PERMISSIONS.show,
          },
          {
            label: 'nav.questions',
            icon: 'ri-questionnaire-line',
            route: '/questions',
            permission: REVIEW_PERMISSIONS.show,
          },
          {
            label: 'nav.reviewSettings',
            icon: 'ri-settings-3-line',
            route: '/review-settings',
            permission: REVIEW_PERMISSIONS.settings,
          },
          {
            label: 'reviewReminders.title',
            icon: 'ri-star-line',
            route: '/review-reminders',
            permission: 'review-reminders.show',
          },
        ],
      },
      {
        label: 'nav.loyalty',
        icon: 'ri-award-line',
        children: [
          {
            label: 'nav.loyaltyProgram',
            icon: 'ri-award-line',
            route: '/loyalty/program',
            permission: LOYALTY_PERMISSIONS.programShow,
          },
          {
            label: 'nav.loyaltyTiers',
            icon: 'ri-medal-line',
            route: '/loyalty/tiers',
            permission: LOYALTY_PERMISSIONS.tiersShow,
          },
          {
            label: 'nav.loyaltyAccounts',
            icon: 'ri-user-star-line',
            route: '/loyalty/accounts',
            permission: LOYALTY_PERMISSIONS.accountsView,
          },
          {
            // Reading the queue is the same grant as proposing an adjustment.
            label: 'nav.loyaltyAdjustments',
            icon: 'ri-scales-3-line',
            route: '/loyalty/adjustments',
            permission: LOYALTY_PERMISSIONS.accountsAdjust,
          },
          {
            label: 'nav.loyaltyReports',
            icon: 'ri-line-chart-line',
            route: '/loyalty/reports',
            permission: [LOYALTY_PERMISSIONS.liabilityView, LOYALTY_PERMISSIONS.reportsView,
              LOYALTY_PERMISSIONS.reconcile, LOYALTY_PERMISSIONS.export],
          },
        ],
      },
      {
        label: 'nav.wallet',
        icon: 'ri-wallet-3-line',
        children: [
          {
            label: 'nav.walletAccounts',
            icon: 'ri-wallet-3-line',
            route: '/wallet/accounts',
            permission: WALLET_PERMISSIONS.accountsShow,
          },
          {
            // Reading the queue is the *approve* grant, not the request one.
            label: 'nav.walletAdjustments',
            icon: 'ri-scales-3-line',
            route: '/wallet/adjustments',
            permission: WALLET_PERMISSIONS.adjustmentsApprove,
          },
          {
            label: 'nav.walletCases',
            icon: 'ri-shield-check-line',
            route: '/wallet/reconciliation-cases',
            permission: WALLET_PERMISSIONS.reconciliationShow,
          },
          {
            label: 'walletOps.cashbackPolicy',
            icon: 'ri-percent-line',
            route: '/wallet/cashback-policy',
            permission: WALLET_PERMISSIONS.cashbackManage,
          },
          {
            label: 'nav.walletReports',
            icon: 'ri-funds-line',
            route: '/wallet/reports',
            permission: WALLET_PERMISSIONS.liabilityShow,
          },
        ],
      },
    ],
  },

  // ── How they are attracted ──────────────────────────────────────────────
  {
    label: 'nav.marketing',
    icon: 'ri-megaphone-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.promotions',
        icon: 'ri-price-tag-2-line',
        children: [
          {
            label: 'nav.coupons',
            icon: 'ri-coupon-3-line',
            route: '/coupons',
            permission: COUPON_PERMISSIONS.show,
          },
          {
            label: 'nav.promotionRules',
            icon: 'ri-price-tag-2-line',
            route: '/promotions',
            permission: PROMOTION_PERMISSIONS.show,
          },
          {
            label: 'nav.flashSales',
            icon: 'ri-flashlight-line',
            route: '/flash-sales',
            permission: FLASH_SALE_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.giftCards',
        icon: 'ri-gift-line',
        children: [
          {
            label: 'nav.giftCardsIssued',
            icon: 'ri-gift-line',
            route: '/gift-cards',
            permission: GIFT_CARD_PERMISSIONS.show,
          },
          {
            label: 'nav.giftCardLiability',
            icon: 'ri-scales-3-line',
            route: '/gift-cards/liability',
            permission: GIFT_CARD_PERMISSIONS.liability,
          },
          {
            label: 'giftCardOps.reconciliation',
            icon: 'ri-scales-3-line',
            route: '/gift-cards/reconciliation',
            permission: 'gift-cards.reconciliation.show',
          },
          {
            label: 'giftCardOps.security',
            icon: 'ri-settings-3-line',
            route: '/gift-cards/security',
            permission: 'gift-cards.security.show',
          },
          {
            label: 'giftCardOps.purchases',
            icon: 'ri-gift-line',
            route: '/gift-cards/purchases',
            permission: 'gift-cards.purchase-offers.show',
          },
          {
            label: 'giftCardOps.exports',
            icon: 'ri-gift-line',
            route: '/gift-cards/exports',
            permission: 'gift-cards.export',
          },
        ],
      },
      {
        label: 'nav.banners',
        icon: 'ri-image-line',
        route: '/banners',
        permission: BANNER_PERMISSIONS.show,
      },
      {
        label: 'nav.recommendations',
        icon: 'ri-sparkling-line',
        route: '/recommendations',
        permission: RECOMMENDATION_PERMISSIONS.show,
      },
    ],
  },

  // ── Who else sells on the store, and what they are paid ─────────────────
  {
    label: 'nav.marketplace',
    icon: 'ri-store-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.vendors',
        icon: 'ri-store-2-line',
        children: [
          {
            label: 'nav.allVendors',
            icon: 'ri-store-2-line',
            route: '/tenant-vendors',
            permission: TENANT_VENDOR_PERMISSIONS.show,
          },
          {
            label: 'nav.vendorAddresses',
            icon: 'ri-map-pin-2-line',
            route: '/tenant-vendors/addresses',
            permission: VENDOR_ADDRESS_PERMISSIONS.show,
          },
          {
            label: 'nav.vendorPayoutAccounts',
            icon: 'ri-bank-card-line',
            route: '/tenant-vendors/payout-accounts',
            permission: VENDOR_PAYOUT_ACCOUNT_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.commissions',
        icon: 'ri-percent-line',
        children: [
          {
            label: 'nav.commissionsEarned',
            icon: 'ri-percent-line',
            route: '/commissions',
            permission: COMMISSION_PERMISSIONS.show,
          },
          {
            // A different grant from the commissions themselves:
            // `commission.manage` gates the whole rule resource, reads
            // included.
            label: 'nav.commissionRules',
            icon: 'ri-git-merge-line',
            route: '/commission-rules',
            permission: COMMISSION_PERMISSIONS.manage,
          },
          {
            label: 'nav.commissionAdjustments',
            icon: 'ri-scales-3-line',
            route: '/commission-adjustments',
            permission: COMMISSION_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.settlements',
        icon: 'ri-file-list-3-line',
        children: [
          {
            label: 'nav.settlementRuns',
            icon: 'ri-file-list-3-line',
            route: '/settlements',
            permission: SETTLEMENT_PERMISSIONS.show,
          },
          {
            label: 'settlements.exceptions.title',
            icon: 'ri-error-warning-line',
            route: '/settlement-exceptions',
            permission: SETTLEMENT_EXCEPTION_PERMISSIONS.show,
          },
          {
            label: 'settlements.paymentEvidence.title',
            icon: 'ri-file-list-3-line',
            route: '/settlement-payment-evidence',
            permission: SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS.show,
          },
          {
            label: 'nav.payouts',
            icon: 'ri-bank-card-line',
            route: '/payouts',
            permission: PAYOUT_PERMISSIONS.show,
          },
          {
            label: 'nav.settlementSettings',
            icon: 'ri-calendar-schedule-line',
            route: '/settlement-settings',
            permission: SETTLEMENT_SETTING_PERMISSIONS.show,
          },
        ],
      },
    ],
  },

  // ── What the storefront says ────────────────────────────────────────────
  {
    label: 'nav.content',
    icon: 'ri-article-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.storefront',
        icon: 'ri-store-3-line',
        children: [
          {
            label: 'nav.storefrontSettings',
            icon: 'ri-store-3-line',
            route: '/storefront/settings',
            permission: STOREFRONT_PERMISSIONS.settings,
          },
          {
            label: 'storefront.design.title',
            icon: 'ri-layout-masonry-line',
            route: '/storefront/design',
            permission: STOREFRONT_PERMISSIONS.settings,
          },
          {
            label: 'nav.storefrontHome',
            icon: 'ri-layout-masonry-line',
            route: '/storefront/home',
            permission: STOREFRONT_PERMISSIONS.home,
          },
        ],
      },
      {
        label: 'nav.pagesAndBlocks',
        icon: 'ri-file-text-line',
        children: [
          {
            label: 'nav.cmsPages',
            icon: 'ri-file-text-line',
            route: '/cms/pages',
            permission: CMS_PAGE_PERMISSIONS.show,
          },
          {
            label: 'nav.contentBlocks',
            icon: 'ri-layout-masonry-line',
            route: '/cms/content-blocks',
            permission: CONTENT_BLOCK_PERMISSIONS.show,
          },
          {
            label: 'nav.navigationMenus',
            icon: 'ri-menu-line',
            route: '/cms/navigation-menus',
            permission: NAVIGATION_MENU_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.helpCenter',
        icon: 'ri-question-answer-line',
        children: [
          {
            label: 'nav.faqs',
            icon: 'ri-question-answer-line',
            route: '/faqs',
            permission: FAQ_PERMISSIONS.show,
          },
          {
            label: 'nav.faqCategories',
            icon: 'ri-folder-2-line',
            route: '/faq-categories',
            permission: FAQ_CATEGORY_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.seo',
        icon: 'ri-search-eye-line',
        children: [
          {
            label: 'nav.seoRedirects',
            icon: 'ri-links-line',
            route: '/seo/redirects',
            permission: SEO_PERMISSIONS.redirects,
          },
          {
            label: 'nav.seoMeta',
            icon: 'ri-price-tag-3-line',
            route: '/seo/meta',
            permission: SEO_PERMISSIONS.meta,
          },
          {
            label: 'nav.seoSettings',
            icon: 'ri-search-eye-line',
            route: '/seo/settings',
            permission: SEO_SETTINGS_ROUTE_PERMISSIONS,
          },
        ],
      },
    ],
  },

  // ── How it all performed ────────────────────────────────────────────────
  {
    label: 'nav.insights',
    icon: 'ri-bar-chart-box-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.reports',
        icon: 'ri-bar-chart-box-line',
        children: [
          {
            label: 'reports.title',
            icon: 'ri-bar-chart-box-line',
            route: '/reports',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'cohortReports.title',
            icon: 'ri-group-line',
            route: '/reports/customer-cohorts',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'merchantLifecycle.title',
            icon: 'ri-store-3-line',
            route: '/reports/merchant-lifecycle',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'shoppingFunnel.title',
            icon: 'ri-filter-line',
            route: '/reports/shopping-funnel',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'bannerPerformance.title',
            icon: 'ri-bar-chart-box-line',
            route: '/reports/banner-performance',
            permission: REPORT_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.operations',
        icon: 'ri-briefcase-line',
        children: [
          {
            label: 'orderOperations.title',
            icon: 'ri-truck-line',
            route: '/reports/order-operations',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.branchOperations.title',
            icon: 'ri-map-pin-line',
            route: '/reports/branch-operations',
            permission: REPORT_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.searchQueryLog',
        icon: 'ri-search-eye-line',
        route: '/search-query-log',
        permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
      },
      {
        label: 'nav.auditLogs',
        icon: 'ri-history-line',
        route: '/audit-logs',
        permission: AUDIT_LOG_PERMISSIONS.show,
      },
    ],
  },

  // ── Configuration: rarely visited, kept out of the operating surface ────
  {
    label: 'nav.myStore',
    icon: 'ri-store-2-line',
    section: STORE_SECTION,
    children: [
      {
        label: 'nav.storeProfile',
        icon: 'ri-profile-line',
        route: '/my-store',
        permission: MY_STORE_PERMISSIONS.show,
      },
      {
        label: 'nav.branches',
        icon: 'ri-map-pin-line',
        route: '/tenant-branches',
        permission: TENANT_BRANCH_PERMISSIONS.show,
      },
      {
        label: 'nav.giftCardPolicies',
        icon: 'ri-settings-3-line',
        route: '/gift-card-policies',
        permission: GIFT_CARD_POLICY_PERMISSIONS.show,
      },
      {
        label: 'nav.workingHours',
        icon: 'ri-time-line',
        route: '/my-store/working-hours',
        permission: MY_STORE_PERMISSIONS.updateWorkingHours,
      },
      {
        label: 'nav.storeOwners',
        icon: 'ri-user-star-line',
        route: '/my-store/owners',
        permission: MY_STORE_PERMISSIONS.updateOwners,
      },
    ],
  },
  {
    label: 'nav.team',
    icon: 'ri-team-line',
    section: STORE_SECTION,
    children: [
      {
        label: 'nav.tenantAdmins',
        icon: 'ri-admin-line',
        route: '/tenant-admins',
        permission: TENANT_ADMIN_PERMISSIONS.show,
      },
      {
        label: 'nav.tenantRoles',
        icon: 'ri-user-settings-line',
        route: '/tenant-roles',
        permission: TENANT_ROLE_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.system',
    icon: 'ri-tools-line',
    section: STORE_SECTION,
    children: [
      {
        label: 'billing.title',
        icon: 'ri-bank-card-line',
        route: '/subscription',
        permission: 'subscriptions.show',
      },
      {
        label: 'nav.operations',
        icon: 'ri-briefcase-line',
        children: [
          {
            label: 'nav.discovery',
            icon: 'ri-store-3-line',
            route: '/discovery',
            permission: 'discovery.manage',
          },
          {
            label: 'cartRecovery.title',
            icon: 'ri-mail-send-line',
            route: '/cart-recovery',
            permission: 'cart-recovery.show',
          },
          {
            label: 'operations.title',
            icon: 'ri-briefcase-line',
            route: '/marketplace-operations',
            permission: 'marketplace-operations.show',
          },
        ],
      },
      {
        label: 'nav.storeSettings',
        icon: 'ri-settings-3-line',
        children: [
          {
            label: 'settingsOverview.title',
            icon: 'ri-settings-2-line',
            route: '/settings-overview',
            permission: SETTINGS_OVERVIEW_PERMISSIONS,
          },
          {
            label: 'featurePolicies.title',
            icon: 'ri-list-settings-line',
            route: '/feature-policies',
            permission: FEATURE_POLICY_PERMISSIONS.manage,
          },
          {
            label: 'nav.storeSettings',
            icon: 'ri-settings-3-line',
            route: '/settings',
            permission: STORE_SETTINGS_PERMISSIONS.show,
          },
          {
            // Any of the four Core keys is enough to have something to read.
            label: 'nav.referenceData',
            icon: 'ri-book-2-line',
            route: '/reference-data',
            permission: REFERENCE_DATA_ROUTE_PERMISSIONS,
          },
        ],
      },
      {
        label: 'nav.notifications',
        icon: 'ri-notification-3-line',
        children: [
          {
            label: 'nav.notificationsInbox',
            icon: 'ri-notification-3-line',
            route: '/notifications/inbox',
          },
          {
            label: 'nav.notificationPreferences',
            icon: 'ri-settings-4-line',
            route: '/notifications/preferences',
          },
          {
            label: 'notificationCampaigns.title',
            icon: 'ri-mail-send-line',
            route: '/notifications/campaigns',
            permission: NOTIFICATION_CAMPAIGN_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.webhooks',
        icon: 'ri-webhook-line',
        route: '/webhooks',
        permission: WEBHOOK_PERMISSIONS.show,
      },
    ],
  },
];
