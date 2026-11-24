// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 60459349. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// 332 permission keys from 46 module tenant_acl.php files,
// plus 1 enforced-but-uncatalogued key(s).
// Tenant surface only — acl.php (platform admin) / vendor_acl.php are out of scope.

/**
 * Every permission key the tenant-admin guard can hold.
 *
 * Keys are opaque strings. Do NOT parse them — the shape is not uniformly
 * `resource.action`: some are multi-segment (`catalog.products.publish`,
 * `inventory.locations.show`, `loyalty.program.activate`) and some resources
 * are snake_case (`user_groups.show`, `orders.update_status`).
 */
export type PermissionKey =
  // Area
  | 'cities.show'
  | 'countries.show'
  | 'states.show'
  // AuditLog
  | 'audit-logs.export'
  | 'audit-logs.show'
  // Banner
  | 'banners.create'
  | 'banners.destroy'
  | 'banners.show'
  | 'banners.update'
  // Brand
  | 'brands.create'
  | 'brands.destroy'
  | 'brands.show'
  | 'brands.update'
  // Cart
  | 'cart-recovery.retry'
  | 'cart-recovery.show'
  // Category
  | 'categories.create'
  | 'categories.destroy'
  | 'categories.show'
  | 'categories.update'
  // Cms
  | 'cms-pages.create'
  | 'cms-pages.destroy'
  | 'cms-pages.publish'
  | 'cms-pages.show'
  | 'cms-pages.update'
  | 'content-blocks.create'
  | 'content-blocks.destroy'
  | 'content-blocks.show'
  | 'content-blocks.update'
  | 'navigation-menus.create'
  | 'navigation-menus.destroy'
  | 'navigation-menus.show'
  | 'navigation-menus.update'
  // Commission
  | 'commission.adjust'
  | 'commission.manage'
  | 'commission.show'
  // Core
  | 'colors.show'
  | 'configs.show'
  | 'import-templates.show'
  | 'tags.show'
  | 'uploads.generate'
  // Coupon
  | 'coupons.create'
  | 'coupons.destroy'
  | 'coupons.export'
  | 'coupons.redemptions.show'
  | 'coupons.show'
  | 'coupons.update'
  // Dashboard
  | 'dashboard.show'
  // Faqs
  | 'faq-categories.create'
  | 'faq-categories.destroy'
  | 'faq-categories.show'
  | 'faq-categories.update'
  | 'faqs.create'
  | 'faqs.destroy'
  | 'faqs.show'
  | 'faqs.update'
  // FlashSale
  | 'flash-sales.activate'
  | 'flash-sales.approve-proposals'
  | 'flash-sales.cancel'
  | 'flash-sales.create'
  | 'flash-sales.destroy'
  | 'flash-sales.end'
  | 'flash-sales.show'
  | 'flash-sales.update'
  // GiftCard
  | 'gift-card-policies.show'
  | 'gift-card-policies.update'
  | 'gift-cards.adjust'
  | 'gift-cards.approve'
  | 'gift-cards.cancel'
  | 'gift-cards.create'
  | 'gift-cards.delivery-manage'
  | 'gift-cards.export'
  | 'gift-cards.liability-report'
  | 'gift-cards.purchase-offers.manage'
  | 'gift-cards.purchase-offers.show'
  | 'gift-cards.purchase-reversals.manage'
  | 'gift-cards.reconciliation.manage'
  | 'gift-cards.reconciliation.show'
  | 'gift-cards.resume'
  | 'gift-cards.security.manage'
  | 'gift-cards.security.show'
  | 'gift-cards.show'
  | 'gift-cards.suspend'
  // Inventory
  | 'inventory.adjustments.create'
  | 'inventory.adjustments.show'
  | 'inventory.balances.show'
  | 'inventory.locations.create'
  | 'inventory.locations.destroy'
  | 'inventory.locations.show'
  | 'inventory.locations.update'
  | 'inventory.movements.show'
  | 'inventory.transfers.create'
  // Invoice
  | 'credit-notes.show'
  | 'invoice-sequences.show'
  | 'invoice-settings.manage'
  | 'invoices.cancel'
  | 'invoices.export'
  | 'invoices.issue'
  | 'invoices.show'
  | 'order-drafts.manage'
  // Loyalty
  | 'loyalty.accounts.adjust'
  | 'loyalty.accounts.approve-large-adjustment'
  | 'loyalty.accounts.manage-status'
  | 'loyalty.accounts.view'
  | 'loyalty.export'
  | 'loyalty.liability.view'
  | 'loyalty.program.activate'
  | 'loyalty.program.manage'
  | 'loyalty.program.show'
  | 'loyalty.reconcile'
  | 'loyalty.reports.view'
  | 'loyalty.tiers.manage'
  | 'loyalty.tiers.show'
  // MarketplaceOps
  | 'marketplace-cases.create'
  | 'marketplace-cases.review'
  | 'marketplace-operations.show'
  | 'marketplace-policies.publish'
  // Notification
  | 'notification-campaigns.cancel'
  | 'notification-campaigns.manage'
  | 'notification-campaigns.send'
  | 'notification-campaigns.show'
  // Order
  | 'orders.add_note'
  | 'orders.amend'
  | 'orders.cancel'
  | 'orders.export'
  | 'orders.show'
  | 'orders.update_status'
  // OrderReturn
  | 'return_policy.manage'
  | 'returns.approve'
  | 'returns.cancel'
  | 'returns.exchange'
  | 'returns.mark_received'
  | 'returns.refund'
  | 'returns.reject'
  | 'returns.restock'
  | 'returns.show'
  | 'returns.update'
  // Payment
  | 'payment-gateways.create'
  | 'payment-gateways.destroy'
  | 'payment-gateways.show'
  | 'payment-gateways.update'
  | 'payment-reconciliation.review'
  | 'payment-reconciliation.show'
  | 'payments.capture.confirm'
  | 'payments.show'
  // PriceList
  | 'price_lists.create'
  | 'price_lists.destroy'
  | 'price_lists.manage_contracts'
  | 'price_lists.manage_items'
  | 'price_lists.publish'
  | 'price_lists.show'
  | 'price_lists.update'
  | 'user_groups.create'
  | 'user_groups.destroy'
  | 'user_groups.manage_members'
  | 'user_groups.show'
  | 'user_groups.update'
  // Pricing
  | 'pricing.product-prices.create'
  | 'pricing.product-prices.destroy'
  | 'pricing.product-prices.show'
  | 'pricing.product-prices.update'
  // Product
  | 'catalog.attributes.manage'
  | 'catalog.products.create'
  | 'catalog.products.destroy'
  | 'catalog.products.export'
  | 'catalog.products.import'
  | 'catalog.products.publish'
  | 'catalog.products.show'
  | 'catalog.products.update'
  // Promotion
  | 'promotions.create'
  | 'promotions.destroy'
  | 'promotions.show'
  | 'promotions.update'
  // RecommendationEngine
  | 'recommendations.manage'
  | 'recommendations.show'
  // Refund
  | 'refund-reconciliation.retry'
  | 'refund-reconciliation.review'
  | 'refund-reconciliation.show'
  | 'refunds.create'
  | 'refunds.self-settle'
  | 'refunds.settle'
  | 'refunds.show'
  | 'refunds.withdraw'
  // Reports
  | 'reports.export'
  | 'reports.generate'
  | 'reports.show'
  // Review
  | 'review-reminders.retry'
  | 'review-reminders.show'
  | 'review_settings.manage'
  | 'reviews.approve'
  | 'reviews.export'
  | 'reviews.reject'
  | 'reviews.respond'
  | 'reviews.show'
  // Search
  | 'search-query-log.show'
  // Seo
  | 'seo.meta.manage'
  | 'seo.redirects.manage'
  | 'seo.settings.manage'
  | 'seo.sitemap.regenerate'
  // Settings
  | 'feature-policies.manage'
  | 'settings.export'
  | 'settings.manage'
  | 'settings.show'
  // SettlementPayout
  | 'payout-reconciliation.import'
  | 'payout-reconciliation.post-return'
  | 'payout-reconciliation.review'
  | 'payout-reconciliation.show'
  | 'payouts.retry'
  | 'payouts.show'
  | 'payouts.update'
  | 'payouts.verify-evidence'
  | 'settlement-exceptions.approve-subsidy'
  | 'settlement-exceptions.review'
  | 'settlement-exceptions.show'
  | 'settlement-payment-evidence.review'
  | 'settlement-payment-evidence.show'
  | 'settlement-payment-evidence.submit'
  | 'settlement-settings.show'
  | 'settlement-settings.update'
  | 'settlements.adjust'
  | 'settlements.approve'
  | 'settlements.create'
  | 'settlements.dispute'
  | 'settlements.export'
  | 'settlements.resolve-dispute'
  | 'settlements.roll-forward'
  | 'settlements.show'
  // Shipping
  | 'shipments.confirm-physical'
  | 'shipments.create'
  | 'shipments.events'
  | 'shipments.fulfillment'
  | 'shipments.retry-fulfillment'
  | 'shipments.show'
  | 'shipments.tracking'
  | 'shipments.update'
  | 'shipping-methods.create'
  | 'shipping-methods.destroy'
  | 'shipping-methods.show'
  | 'shipping-methods.update'
  | 'shipping-rates.create'
  | 'shipping-rates.destroy'
  | 'shipping-rates.show'
  | 'shipping-rates.update'
  | 'shipping-zones.create'
  | 'shipping-zones.destroy'
  | 'shipping-zones.show'
  | 'shipping-zones.update'
  // ShippingProvider
  | 'shipping-labels.create'
  | 'shipping-labels.destroy'
  | 'shipping-labels.show'
  | 'shipping-providers.credentials'
  | 'shipping-providers.destroy'
  | 'shipping-providers.enable'
  | 'shipping-providers.reconcile-cod'
  | 'shipping-providers.show'
  | 'shipping-providers.vendor-labels'
  | 'shipping-rate-quotes.create'
  | 'shipping-rate-quotes.destroy'
  | 'shipping-rate-quotes.show'
  // Storefront
  | 'discovery.manage'
  | 'storefront.home.manage'
  | 'storefront.settings.manage'
  // Subscription
  | 'subscriptions.manage'
  | 'subscriptions.show'
  // SupportTicket
  | 'support-tickets.assign'
  | 'support-tickets.escalate'
  | 'support-tickets.reply'
  | 'support-tickets.show'
  | 'support-tickets.transition'
  | 'support-tickets.update'
  // Tax
  | 'taxes.create'
  | 'taxes.destroy'
  | 'taxes.show'
  | 'taxes.update'
  // Tenant
  | 'my-tenant-management.destroy'
  | 'my-tenant-management.show'
  | 'my-tenant-management.store'
  | 'my-tenant-management.update'
  | 'my-tenant-management.update-owners'
  | 'my-tenant-management.update-working-hours'
  | 'tenant-admins.assign-branches'
  | 'tenant-branches.create'
  | 'tenant-branches.destroy'
  | 'tenant-branches.lifecycle'
  | 'tenant-branches.show'
  | 'tenant-branches.update'
  // TenantAdmin
  | 'roles.show'
  | 'tenant-admins.create'
  | 'tenant-admins.destroy'
  | 'tenant-admins.export'
  | 'tenant-admins.import'
  | 'tenant-admins.show'
  | 'tenant-admins.update'
  | 'tenant-roles.create'
  | 'tenant-roles.destroy'
  | 'tenant-roles.show'
  | 'tenant-roles.update'
  // User
  | 'users.create'
  | 'users.destroy'
  | 'users.export'
  | 'users.import'
  | 'users.show'
  | 'users.update'
  // Vendor
  | 'tenant-vendors.approve'
  | 'tenant-vendors.commission-update'
  | 'tenant-vendors.fulfillment-update'
  | 'tenant-vendors.pending'
  | 'tenant-vendors.placements-manage'
  | 'tenant-vendors.placements-verify'
  | 'tenant-vendors.reject'
  | 'tenant-vendors.show'
  | 'tenant-vendors.suspend'
  | 'vendor-payout-accounts.show'
  // Wallet
  | 'wallet.accounts.close'
  | 'wallet.accounts.freeze'
  | 'wallet.accounts.show'
  | 'wallet.accounts.unfreeze'
  | 'wallet.adjustments.approve'
  | 'wallet.adjustments.reject'
  | 'wallet.adjustments.request'
  | 'wallet.cashback.manage'
  | 'wallet.exports.create'
  | 'wallet.ledger.show'
  | 'wallet.liability.show'
  | 'wallet.reconciliation.resolve'
  | 'wallet.reconciliation.show'
  // Webhook
  | 'webhook-deliveries.retry'
  | 'webhook-deliveries.diagnostics'
  | 'webhook-deliveries.show'
  | 'webhooks.create'
  | 'webhooks.destroy'
  | 'webhooks.show'
  | 'webhooks.test'
  | 'webhooks.update'
  // enforced by tenantPermission: middleware but absent from every tenant_acl.php
  | 'currencies.show';

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'audit-logs.export',
  'audit-logs.show',
  'banners.create',
  'banners.destroy',
  'banners.show',
  'banners.update',
  'brands.create',
  'brands.destroy',
  'brands.show',
  'brands.update',
  'cart-recovery.retry',
  'cart-recovery.show',
  'catalog.attributes.manage',
  'catalog.products.create',
  'catalog.products.destroy',
  'catalog.products.export',
  'catalog.products.import',
  'catalog.products.publish',
  'catalog.products.show',
  'catalog.products.update',
  'categories.create',
  'categories.destroy',
  'categories.show',
  'categories.update',
  'cities.show',
  'cms-pages.create',
  'cms-pages.destroy',
  'cms-pages.publish',
  'cms-pages.show',
  'cms-pages.update',
  'colors.show',
  'commission.adjust',
  'commission.manage',
  'commission.show',
  'configs.show',
  'content-blocks.create',
  'content-blocks.destroy',
  'content-blocks.show',
  'content-blocks.update',
  'countries.show',
  'coupons.create',
  'coupons.destroy',
  'coupons.export',
  'coupons.redemptions.show',
  'coupons.show',
  'coupons.update',
  'credit-notes.show',
  'currencies.show',
  'dashboard.show',
  'discovery.manage',
  'faq-categories.create',
  'faq-categories.destroy',
  'faq-categories.show',
  'faq-categories.update',
  'faqs.create',
  'faqs.destroy',
  'faqs.show',
  'faqs.update',
  'feature-policies.manage',
  'flash-sales.activate',
  'flash-sales.approve-proposals',
  'flash-sales.cancel',
  'flash-sales.create',
  'flash-sales.destroy',
  'flash-sales.end',
  'flash-sales.show',
  'flash-sales.update',
  'gift-card-policies.show',
  'gift-card-policies.update',
  'gift-cards.adjust',
  'gift-cards.approve',
  'gift-cards.cancel',
  'gift-cards.create',
  'gift-cards.delivery-manage',
  'gift-cards.export',
  'gift-cards.liability-report',
  'gift-cards.purchase-offers.manage',
  'gift-cards.purchase-offers.show',
  'gift-cards.purchase-reversals.manage',
  'gift-cards.reconciliation.manage',
  'gift-cards.reconciliation.show',
  'gift-cards.resume',
  'gift-cards.security.manage',
  'gift-cards.security.show',
  'gift-cards.show',
  'gift-cards.suspend',
  'import-templates.show',
  'inventory.adjustments.create',
  'inventory.adjustments.show',
  'inventory.balances.show',
  'inventory.locations.create',
  'inventory.locations.destroy',
  'inventory.locations.show',
  'inventory.locations.update',
  'inventory.movements.show',
  'inventory.transfers.create',
  'invoice-sequences.show',
  'invoice-settings.manage',
  'invoices.cancel',
  'invoices.export',
  'invoices.issue',
  'invoices.show',
  'loyalty.accounts.adjust',
  'loyalty.accounts.approve-large-adjustment',
  'loyalty.accounts.manage-status',
  'loyalty.accounts.view',
  'loyalty.export',
  'loyalty.liability.view',
  'loyalty.program.activate',
  'loyalty.program.manage',
  'loyalty.program.show',
  'loyalty.reconcile',
  'loyalty.reports.view',
  'loyalty.tiers.manage',
  'loyalty.tiers.show',
  'marketplace-cases.create',
  'marketplace-cases.review',
  'marketplace-operations.show',
  'marketplace-policies.publish',
  'my-tenant-management.destroy',
  'my-tenant-management.show',
  'my-tenant-management.store',
  'my-tenant-management.update',
  'my-tenant-management.update-owners',
  'my-tenant-management.update-working-hours',
  'navigation-menus.create',
  'navigation-menus.destroy',
  'navigation-menus.show',
  'navigation-menus.update',
  'notification-campaigns.cancel',
  'notification-campaigns.manage',
  'notification-campaigns.send',
  'notification-campaigns.show',
  'order-drafts.manage',
  'orders.add_note',
  'orders.amend',
  'orders.cancel',
  'orders.export',
  'orders.show',
  'orders.update_status',
  'payment-gateways.create',
  'payment-gateways.destroy',
  'payment-gateways.show',
  'payment-gateways.update',
  'payment-reconciliation.review',
  'payment-reconciliation.show',
  'payments.capture.confirm',
  'payments.show',
  'payout-reconciliation.import',
  'payout-reconciliation.post-return',
  'payout-reconciliation.review',
  'payout-reconciliation.show',
  'payouts.retry',
  'payouts.show',
  'payouts.update',
  'payouts.verify-evidence',
  'price_lists.create',
  'price_lists.destroy',
  'price_lists.manage_contracts',
  'price_lists.manage_items',
  'price_lists.publish',
  'price_lists.show',
  'price_lists.update',
  'pricing.product-prices.create',
  'pricing.product-prices.destroy',
  'pricing.product-prices.show',
  'pricing.product-prices.update',
  'promotions.create',
  'promotions.destroy',
  'promotions.show',
  'promotions.update',
  'recommendations.manage',
  'recommendations.show',
  'refund-reconciliation.retry',
  'refund-reconciliation.review',
  'refund-reconciliation.show',
  'refunds.create',
  'refunds.self-settle',
  'refunds.settle',
  'refunds.show',
  'refunds.withdraw',
  'reports.export',
  'reports.generate',
  'reports.show',
  'return_policy.manage',
  'returns.approve',
  'returns.cancel',
  'returns.exchange',
  'returns.mark_received',
  'returns.refund',
  'returns.reject',
  'returns.restock',
  'returns.show',
  'returns.update',
  'review-reminders.retry',
  'review-reminders.show',
  'review_settings.manage',
  'reviews.approve',
  'reviews.export',
  'reviews.reject',
  'reviews.respond',
  'reviews.show',
  'roles.show',
  'search-query-log.show',
  'seo.meta.manage',
  'seo.redirects.manage',
  'seo.settings.manage',
  'seo.sitemap.regenerate',
  'settings.export',
  'settings.manage',
  'settings.show',
  'settlement-exceptions.approve-subsidy',
  'settlement-exceptions.review',
  'settlement-exceptions.show',
  'settlement-payment-evidence.review',
  'settlement-payment-evidence.show',
  'settlement-payment-evidence.submit',
  'settlement-settings.show',
  'settlement-settings.update',
  'settlements.adjust',
  'settlements.approve',
  'settlements.create',
  'settlements.dispute',
  'settlements.export',
  'settlements.resolve-dispute',
  'settlements.roll-forward',
  'settlements.show',
  'shipments.confirm-physical',
  'shipments.create',
  'shipments.events',
  'shipments.fulfillment',
  'shipments.retry-fulfillment',
  'shipments.show',
  'shipments.tracking',
  'shipments.update',
  'shipping-labels.create',
  'shipping-labels.destroy',
  'shipping-labels.show',
  'shipping-methods.create',
  'shipping-methods.destroy',
  'shipping-methods.show',
  'shipping-methods.update',
  'shipping-providers.credentials',
  'shipping-providers.destroy',
  'shipping-providers.enable',
  'shipping-providers.reconcile-cod',
  'shipping-providers.show',
  'shipping-providers.vendor-labels',
  'shipping-rate-quotes.create',
  'shipping-rate-quotes.destroy',
  'shipping-rate-quotes.show',
  'shipping-rates.create',
  'shipping-rates.destroy',
  'shipping-rates.show',
  'shipping-rates.update',
  'shipping-zones.create',
  'shipping-zones.destroy',
  'shipping-zones.show',
  'shipping-zones.update',
  'states.show',
  'storefront.home.manage',
  'storefront.settings.manage',
  'subscriptions.manage',
  'subscriptions.show',
  'support-tickets.assign',
  'support-tickets.escalate',
  'support-tickets.reply',
  'support-tickets.show',
  'support-tickets.transition',
  'support-tickets.update',
  'tags.show',
  'taxes.create',
  'taxes.destroy',
  'taxes.show',
  'taxes.update',
  'tenant-admins.assign-branches',
  'tenant-admins.create',
  'tenant-admins.destroy',
  'tenant-admins.export',
  'tenant-admins.import',
  'tenant-admins.show',
  'tenant-admins.update',
  'tenant-branches.create',
  'tenant-branches.destroy',
  'tenant-branches.lifecycle',
  'tenant-branches.show',
  'tenant-branches.update',
  'tenant-roles.create',
  'tenant-roles.destroy',
  'tenant-roles.show',
  'tenant-roles.update',
  'tenant-vendors.approve',
  'tenant-vendors.commission-update',
  'tenant-vendors.fulfillment-update',
  'tenant-vendors.pending',
  'tenant-vendors.placements-manage',
  'tenant-vendors.placements-verify',
  'tenant-vendors.reject',
  'tenant-vendors.show',
  'tenant-vendors.suspend',
  'uploads.generate',
  'user_groups.create',
  'user_groups.destroy',
  'user_groups.manage_members',
  'user_groups.show',
  'user_groups.update',
  'users.create',
  'users.destroy',
  'users.export',
  'users.import',
  'users.show',
  'users.update',
  'vendor-payout-accounts.show',
  'wallet.accounts.close',
  'wallet.accounts.freeze',
  'wallet.accounts.show',
  'wallet.accounts.unfreeze',
  'wallet.adjustments.approve',
  'wallet.adjustments.reject',
  'wallet.adjustments.request',
  'wallet.cashback.manage',
  'wallet.exports.create',
  'wallet.ledger.show',
  'wallet.liability.show',
  'wallet.reconciliation.resolve',
  'wallet.reconciliation.show',
  'webhook-deliveries.retry',
  'webhook-deliveries.diagnostics',
  'webhook-deliveries.show',
  'webhooks.create',
  'webhooks.destroy',
  'webhooks.show',
  'webhooks.test',
  'webhooks.update',
] as const;

/**
 * Keys the backend enforces but never lists in `GET /permissions`.
 *
 * A CUSTOM role can therefore never be granted one, so the role editor must
 * exclude them from its matrix. Route guards and nav entries may still use
 * them: an ALL role passes, a CUSTOM role is denied — which matches the server.
 */
export const UNCATALOGUED_PERMISSION_KEYS: readonly PermissionKey[] = [
  'currencies.show',
] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
