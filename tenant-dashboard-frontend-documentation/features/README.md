# Feature reference

One row per routed feature: where it lives, what gates it, which backend module
answers it, and the contract detail most likely to surprise the next person.

**This table is a map, not a specification.** The specification is the backend
checkout — `Modules/<Name>/routes/tenant-api.php` and the controller, request
and resource behind it — and, for anything already implemented, the doc comment
at the top of the feature's API service, which is written against that checkout.
Where the two disagree, the route file wins and this file is wrong.

Permission keys are listed by their feature's `*.permissions.ts`, which is the
only place a key may be spelled. Counts are of distinct keys that file declares,
including keys it borrows from another module.

## Store and team

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `dashboard` | `/dashboard` | 8 | `Dashboard` | Widget keys are `overview, summary, revenue, orders, low_stock, products, support`. The screen reads **`summary`** alone — the one composite key, added for it: counters, a gap-filled revenue series, the period's status breakdown, top products, recent orders and the low-stock items, in one response. The tiles borrow seven *other* features' show keys, so a tile or a link hides rather than 403s. |
| `my-store` | `/my-store` | 6 | `Tenant` | A **singleton** — `GET/PUT /me`, no `{id}`. Working hours and owners are their own `POST` routes; the suspension state feeds the layout banner. |
| `tenant-branches` | `/tenant-branches` | 4 | `Tenant` | Shares `my-tenant-management.*` with My Store: a branch is not its own resource in the ACL. |
| `tenant-roles` | `/tenant-roles` | 4 | `TenantAdmin` | The assignable catalogue is `GET /permissions` (**not** `/tenant-permissions`), and the matrix excludes `UNCATALOGUED_PERMISSION_KEYS`. |
| `tenant-admins` | `/tenant-admins` | 4 | `TenantAdmin` | `deactivate` rather than delete for a colleague; self-deactivation is blocked client-side. |
| `profile` | `/profile` | — | `Auth` | `/change-password` (not `/me/change-password`), `old_password`, and no `get-fcm-token` — registered devices cannot be listed back. |
| `store-settings` | `/settings` | 3 | `Settings` | The one **self-describing** resource: every entry carries `type`, `display_name` and `writable`, so the screen renders the registry rather than a key list. Key is `settings.manage`, not `.update`. |

## Catalogue

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `products` | `/products` | 7 | `Product` | Paths sit under a module prefix (`/product/products`). Variants and images are detail tabs; images use presigned upload. |
| `attributes` | `/attributes` | 1 | `Product` | Groups → attributes → values, all behind the single key `catalog.attributes.manage`. |
| `categories` | `/categories` | 4 | `Category` | Under `/category/categories`; keeps the tree view. |
| `brands`, `taxes`, `banners` | `/brands`, `/taxes`, `/banners` | 4 each | `Brand`, `Tax`, `Banner` | The conventional four keys; `toggle-is-active` is PATCH and gated on `update`. |
| `product-prices` | `/product-prices` | 4 | `Pricing` | Plain `apiResource` under `pricing.product-prices.*`. |
| [`price-lists`, `user-groups`](price-lists.md) | `/price-lists`, `/user-groups` | 10 | `PriceList` | `price_lists.show` allows reading prices. `price_lists.manage_items` allows editing and deleting prices. |
| `inventory` | `/inventory/*` | 8 | `Inventory` | Locations, balances, adjustments and movements; `inventory.locations.show` is `show`, not `index`. |

## Customers and marketplace

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `users` | `/users` | 6 | `User` | Customers. Async export **and** import with validate-then-commit. |
| `tenant-vendors` | `/tenant-vendors` | 7 | `Vendor` | Oversight only: index + show plus approve/suspend/reject/pending and a commission write. |

## Commerce

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `orders` | `/orders` | 5 | `Order` | `orders.update_status` and `orders.add_note` are separate keys — note the snake_case, which is not the usual `resource.action` shape. |
| `returns` | `/returns` | 8 | `OrderReturn` | Six lifecycle keys plus `return_policy.manage`, which belongs to a different screen. |
| `payments` | `/payments`, `/payment-gateways`, `/refunds` | 10 | `Payment`, `Refund` | Three resources in one feature; refunds are created under `/orders/{id}/refunds`. |
| `invoices` | `/invoices` | 5 | `Invoice` | Credit notes and invoice settings ride along; `invoices.cancel` is its own key. |
| `shipping` | `/shipping-zones`, `/shipping-methods`, `/shipping-rates`, `/shipments` | 16 | `Shipping` | Zones → methods → rates as nested detail tabs, plus the shipment lifecycle. |
| `shipping-providers` | `/shipping-providers`, `/shipping-rate-quotes` | 10 | `ShippingProvider` | `credentials` is its own key; labels are a third resource. |

## Marketing

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `coupons` | `/coupons` | 6 | `Coupon` | Redemptions are a separate show key; the export is **throttled** server-side. |
| `promotions` | `/promotions` | 4 | `Promotion` | Activation runs an overlap check the update route does not, so status is not editable on the form. |
| `flash-sales` | `/flash-sales` | 7 | `FlashSale` | Four lifecycle keys (`activate`, `end`, `cancel`, …); a refused transition is a **404**, not a 409. |
| `gift-cards` | `/gift-cards`, `/gift-card-policies` | 9 | `GiftCard` | Addressed by **uuid**, not id. The ACL keys are built by `array_map`, one of the three ACL shapes the generator handles. |
| `loyalty` | `/loyalty/*` | 13 | `Loyalty` | Programme versions, tiers, accounts and adjustments. `LoyaltyException` has **no renderer**, so "no programme" arrives as a 500. |
| `wallet` | `/wallet/*` | 12 | `Wallet` | Money is a string end to end; adjustments carry an `Idempotency-Key` header; the export's `/download` answers JSON, not a file. |
| `recommendations` | `/recommendations` | 2 | `RecommendationEngine` | Pins can be written but **never read back** — there is no index for them. |

## Finance

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `commissions` | `/commissions`, `/commission-rules`, `/commission-adjustments` | 3 | `Commission` | `commission.manage` gates rule **reads** as well as writes, so a role with `commission.show` sees commissions but not the rules behind them. |
| `settlements` | `/settlements`, `/payouts`, `/settlement-settings` | 12 | `SettlementPayout` | Approving a settlement answers a **payout**; settlement settings are addressed by *vendor* id; `payouts.retry` is the only transition with its own key. |

## Content

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `cms` | `/cms/pages`, `/cms/content-blocks`, `/cms/navigation-menus` | 13 | `CMS` | `cms-pages.publish` gates publish **and** archive **and** the generic status route. A menu's `items` is a whole-set replacement, and a new item cannot be a parent in the same save. |
| `faqs` | `/faqs`, `/faq-categories` | 8 | `Faqs` | `is_active` is **required** on both verbs; reorder submits the whole visible page. |
| `seo` | `/seo/*` | 4 | `Seo` | Each key gates a whole controller, so "manage" covers reading. `PUT /seo-settings` drops nulls, so a setting cannot be cleared. |
| `storefront` | `/storefront/*` | 2 | `Storefront` | Branding round-trips a URL out and a path in, with no upload route. `home_config` is validated as a flat whitelist, so the client prunes each section. The ACL uses the third shape (key as array key). |
| `reviews` | `/reviews`, `/questions`, `/review-settings` | 5 | `Review` | `reviews.export` is catalogued but has **no route**. Questions borrow the review keys. A rejection reason is required and never returned. |

## Operations

| Feature | Route(s) | Keys | Backend | Worth knowing |
|---|---|---|---|---|
| `support-tickets` | `/support-tickets` | 2 | `SupportTicket` | No create, no delete, no export. The ticket's message thread is loaded server-side but **not serialised**, so only the original text and one reply are readable. |
| `webhooks` | `/webhooks` | 7 | `Webhook` | The signing secret exists only in the create and rotate responses. Statuses arrive as enum **names**. A refused replay is a 404. The event catalogue is not exposed and is carried client-side. |
| `audit-logs` | `/audit-logs` | 2 | `AuditLog` | `GET /export` answers up to 10 000 **JSON rows**, not a file — the screen converts to CSV. Neither actor is resolved. |
| `notifications` | `/notifications/*` | 0 | `Notification` | **Ungated on purpose**: no `tenant_acl.php` exists. Every row is already the reader's own. Subscribing is idempotent and is how channels are changed. |
| `search-query-log` | `/search-query-log` | 1 | `Search` | Three filters survive the controller's hand-built array. Naming another tenant is a 404. |
| `reports` | `/reports/:type` | 2 | `Reports` | Precomputed snapshots matched **exactly** on (granularity, from, to); anything else is a 200 with `available: false`. The export job has its own status vocabulary. |
| `reference-data` | `/reference-data` | 4 | `Core`, `Currency`, `Area` | Six tabs, each gated on its own key from a different module. `currencies.show` is enforced but uncatalogued; geography is enforced by nothing. |

## Shared and infrastructure

| Area | Where | Worth knowing |
|---|---|---|
| Auth | `features/auth`, `core/auth` | Login answers the actor under **`tenant_admin`** and eager-loads no role, so a successful sign-in is followed by `/auth/get-info`. The role's `permissions` list is omitted by `BaseTenantRoleResource`, so `SessionPermissionsHydrator` fetches it and `PermissionService.has()` runs permissive while it is unknown. |
| Tenant identity | `core/interceptors/tenant-identity.interceptor.ts` | The **only** file allowed to name `X-Tenant-ID`, and only for the five pre-token auth requests. Everything else takes its tenant from the JWT. |
| Geography | `features/geo` | Read-only. There is no `list-dropdown` on this guard, so option feeds project the paginated index, and the parent filters are **snake_case** (`country_id`, `state_id`) — a camelCase key is silently dropped. |
| Currencies | `features/currencies` | Read-only: index, `list-dropdown`, show. `currencies.show` is enforced but uncatalogued, so only an ALL role can read the list. |
| Icons | `styles/_remixicon-subset.scss` | Generated from the `ri-*` tokens in `src/**` (`bun run gen:icons`). Adding an icon to a template without regenerating fails `gen:icons:check`. |
| Enums and keys | `domain/enums/*`, `core/authorization/permission-keys.ts` | Generated from the backend (`bun run gen:types`), committed, never hand-edited. 131 enums, 259 keys. |
| i18n | `public/i18n/{en,ar}.json` | Merged from `.i18n-fragments/*` (`bun run i18n:merge`), which refuses a key present in one locale only, or an Arabic value byte-identical to the English one. |

## Deliberately absent

| Not built | Why |
|---|---|
| Job centre | No tenant route exposes job status across features; each async export polls its own module. |
| Geo, currency, colour and tag editing | Platform reference data. The tenant guard exposes reads only. |
| Notification broadcasting | `notifications.send`/`resend`/`destroy` belong to `admin-api` and are absent from the tenant key union. |
| Settings import | `POST /settings/import` is admin-only: it would bypass the registry's `tenant_writable` whitelist. |
| Cart, wishlist | The tenant route files for both modules are empty. |
