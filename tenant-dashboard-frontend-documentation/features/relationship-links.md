# Relationship links — app-wide inventory (2026-09-20)

**Must related-data references be clickable? Yes — wherever a real, permitted destination
exists.** Any place the UI names another record, the label navigates to that record's detail
route by its real model id, through `app-entity-link` (inline) or `DataTableColumn.reference`
(table cells), resolved by `shared/utils/entity-destinations.ts`. Never a hand-rolled
`routerLink` per page, never a second linking mechanism.

**Plain text is correct — never a dead link — when** the id is missing from the payload, the
polymorphic actor type is unknown, no detail route is implemented for that entity, or the role
lacks the target's `show` permission. On this surface a platform admin, vendor admin or
customer *actor* is a real record with no tenant-side page; geo (country/state/city), currency,
colour and tag have no detail route at all; and an order/invoice line is a frozen snapshot.

## Wrong route — links to a 404 today

| file:line | builds | route actually keys on |
|---|---|---|
| `loyalty/pages/loyalty-views.ts:208` | `/loyalty/tiers/{id}` | `public_id` (uuid) — `loyalty-tier-list.component.ts:131` uses it correctly |
| `wallet/pages/wallet-views.ts:300` | `/wallet/reconciliation-cases/{id}` | `public_id` (uuid) — `wallet-case-list.component.ts:135` correct |
| `settlements/pages/settlement-views.ts:175` | `/settlement-settings/{id}` | `vendor_id` — `settlement-setting-list.component.ts:155` correct |

`ENTITY_DESTINATIONS['commission-adjustment']` is a dangling destination: `/commission-adjustments`
has no `:id` route. No consumer today.

## LINK IT — destination and id both exist (frontend only)

| feature | file:line | field | target |
|---|---|---|---|
| support-tickets | `support-ticket-detail.component.html:97` | `reviewed_by.name` | tenant-admin |
| support-tickets | `support-ticket-list.component.ts:141` | creator `Customer #id` | user (`supportTicketCreatorLink()` already written) |
| audit-logs | `audit-log-views.ts:15-32`, `audit-log-detail.component.ts:117` | causer | tenant-admin via `morphActorEntityType()` |
| audit-logs | `audit-log-views.ts:35-45`, `audit-log-detail.component.ts:113` | subject `ClassName #id` | needs an FQCN→`EntityType` map; unmapped classes stay text |
| tenant-vendors | `tenant-vendor-views.ts:33` | `vendor.name` headline cell | tenant-vendor (`row.id` is the association id) |
| my-store | `my-store-owners.component.ts:121` | owner chips | tenant-admin |
| wallet | `wallet-account-detail.component.html:16`, `:113` | `account.user.name` | user |
| loyalty | `loyalty-views.ts:264` | account `tier.code` | loyalty-tier (needs the string-id path) |
| settlements | `payout-detail.component.ts:170` | `settlement_id` | settlement |
| settlements | `settlement-detail.component.ts:230` | "view payouts" after approve | payout (`createdPayoutId()` is known) |
| commissions | `commission-views.ts:162` | rule scope | product / category (`product_id`, `category_id` both returned) |
| commissions | `commission-views.ts:210` | adjustment `order_id` | order |
| commissions | `commission-detail.component.html:139` | `commission_rule_id` | commission-rule |
| invoices | `invoice-views.ts:71` | invoice line `name`/`sku` | product (`product_id` on `InvoiceResource:54`) |
| invoices | `invoice-views.ts:190` | credit note `invoice_id` | invoice |
| shipping | `shipping-method-form.component.html:65` | `lockedZoneName()` | shipping-zone |
| shipping | `shipping-rate-form.component.html:61` | `lockedMethodName()` | shipping-method |
| shipping-providers | `rate-quote-form.component.html:63` | entered `shipment_id` | shipment |
| seo | `seo-meta.component.html:72` | `entity_type` + `entity_id` | product / category / brand |
| storefront | `storefront-home.component.html:152` | home-section `category_id` | category |
| cms | `navigation-menu-form.component.html:275` | menu item `entity_id` | category |
| price-lists | `price-list-views.ts:37`, `price-list-detail.component.html:88` | audience user group | user-group *(needs the new key)* |
| inventory | `inventory-list-views.ts:315` | movement `reference_type` = `InventoryAdjustment` | inventory-adjustment (narrow morph map) |
| reports | `report-view.component.html:161` | `top_products` rows | product (`product_id` present; per-section opt-in) |

Missing `ENTITY_DESTINATIONS` keys whose routes already exist: **`user-group`**, **`cms-page`**,
**`faq-category`**.

## NEEDS BACKEND ID — a name is shown, the resource omits the id

| Backend file | Missing | Blocks |
|---|---|---|
| `Modules/Tenant/…/Tenant/TenantBranch/BaseTenantBranchResource.php` | `created_by` / `updated_by` `{id,name,type}` (Admin variant has them) | branch detail audit rows (2) — and `tenant-branch.model.ts:113` wrongly types them as required |
| `Modules/User/…/Tenant/User/UserResource.php` | `created_by` / `updated_by`; even the Admin block lacks `type` | user detail audit rows (2) |
| `Modules/Vendor/…/VendorAddressResource.php`, `…/Tenant/VendorPayoutAccount/VendorPayoutAccountResource.php` | `tenant_vendor_id` | vendor cell on 2 lists |
| `Modules/SettlementPayout/…/Tenant/{Settlement,Payout,SettlementSetting}Resource.php` | `tenant_vendor_id` + `vendor_name` | 4 vendor cells |
| `Modules/Commission/…/Tenant/{OrderItemCommission,CommissionAdjustment}Resource.php` | `tenant_vendor_id` + name | 3 vendor cells |
| `Modules/Inventory/…/{InventoryBalance,InventoryMovement}Resource.php`, `Shared/InventoryAdjustmentItemResource.php` | `product_id` beside `variant_id` | 4 product cells |
| `Modules/Pricing/…/Tenant/ProductPrice/ProductPriceResource.php` | `product_id` | product-prices list |
| `Modules/PriceList/…/Tenant/PriceListItem/PriceListItemResource.php` | `product_id`, `sku` | price-list items |
| `Modules/OrderReturn/…/Tenant/OrderReturnController.php:92` | eager-load `items.orderItem` (Admin already does) | returned product name + link on every return |
| `Modules/Loyalty/…/LoyaltyAccountService.php:166-186` | loads `user`/`tier` then omits both from the payload | loyalty account detail cannot name its own subject |
| `Modules/Wallet/…/WalletReportingService.php:104-130` | numeric `wallet_account_id` where routes take uuid; no `user` | wallet case detail has no customer |
| `Modules/Dashboard/…/DashboardRepository.php` | `user_id` beside `customer_name`; `location_id` beside `location_code` | dashboard recent-orders customer |
| `Modules/Invoice/App/Filters/InvoiceFilter.php` | no `userId()` | a customer → Invoices tab; `invoice-filters.model.ts:62` specs one that is unbacked |

## CORRECTLY TEXT — verified, leave as prose

Geo (country/state/city) and currency everywhere — no tenant detail route. Vendor on shipment
and order detail — `vendor` is deliberately absent from the map. Inventory location — no route.
Order/invoice line snapshots (`order-views.ts:52-60` documents the rule). Credit-note self id,
payment self id, order-item, payment gateway, shipping provider, return shipment, FAQ/CMS
targets where no key exists. Audit actors of type `admin`, `vendor_admin`, `user`. Notification
`data` bag and search-query rows carry no entity reference at all. Settings keys, counts and
identifiers are not records.
