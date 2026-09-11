# Tenant Admin Dashboard — Build Plan

## Context

The user wants a **Tenant Admin dashboard** (client for the Laravel `tenant-api` guard, base `/api/tenant/v1`) built as a near-clone of the existing **Platform Admin dashboard**: same Tagus-ported design system, same shared components, same conventions, same tooling — only the API surface, permissions, navigation, and feature set change.

The target repo is empty (only `.git`, remote set, zero commits). The admin dashboard is a mature Angular 22 app (~60 features, 48 shared components, 328 specs). The backend exposes ~459 tenant endpoints across 45 modules.

**Decisions made by the user:** full port of every tenant module, executed in shippable phases; **Bun** as package manager.

### Reference paths (save to memory as step 0 of execution)

| Role | Path |
|---|---|
| TARGET (this repo) | `C:\Users\mahmo\OneDrive - Wardlin\Desktop\My Projects\4-Personal Projects\Angular-Multitenancy-Ecommerce-Tenant-Dashboard-Frontend` |
| ADMIN dashboard (template to clone) | `C:\Users\mahmo\OneDrive - Wardlin\Desktop\My Projects\4-Personal Projects\Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend` |
| BACKEND (ground truth, sibling, commit ddd04e02) | `C:\Users\mahmo\OneDrive - Wardlin\Desktop\My Projects\4-Personal Projects\Laravel-Multitenancy-Ecommerce-Single-DB` |

Tenant route files: `BACKEND/Modules/<Module>/routes/tenant-api.php` (route names `tenant-api.*`). Tenant ACL: `BACKEND/Modules/<Module>/config/tenant_acl.php` (42 files, ~220 keys). Tenant resources: `Modules/<M>/App/resources/Tenant/**` or `Modules/<M>/App/Http/Resources/Tenant/**`. Tenant requests: `Modules/<M>/App/Http/Requests/Tenant/**`. API reference: `BACKEND/documentation/api-reference.md` lines 1468–3096. Postman: `BACKEND/documentation/postman/Tenant APIs.postman_collection.json`.

## Verified facts that shape the design

- **Login returns `tenant_admin`, not `admin`**: `Modules/Auth/App/Http/Controllers/Tenant/AuthController.php:43`. Auth endpoints otherwise identical to admin (`/auth/login {identity,password}`, `/auth/logout`, `/auth/refresh-token`, `/auth/get-info`, `/auth/update-info`, `/change-password {old_password,password}`, OTP reset flow with `code`).
- **Permission model identical**: `role.permission_type` 1=ALL / 2=CUSTOM, `role.permissions[]`; enforced by `tenantPermission:` middleware → 403. Catalog endpoint is **`GET /permissions`** (admin app's tenant-roles feature calls `/tenant-permissions` — path changes).
- **Tenant scope comes only from the JWT claim.** Never send `tenant_id` in payloads, never `?tenantId=`, never `X-Tenant-ID`. 404 for out-of-scope.
- **ACL file shapes are irregular** (breaks the admin generator's single regex):
  - Shape A (most): `['key' => 'orders.show', 'name' => …]`
  - Shape B (`Modules/GiftCard/config/tenant_acl.php`): `array_map(fn($a) => ['key' => 'gift-cards.'.$a, …], ['show','create',…])`
  - Shape C (`Modules/Storefront/config/tenant_acl.php`): `'storefront' => ['storefront.settings.manage' => ['name'=>…], …]` (key is the array key)
- **`currencies.show`** is enforced by routes but `Modules/Currency/config/` has no `tenant_acl.php` (backend gap). `reports.show/export` exist. Notifications need auth only (no key).
- Dashboard widget keys for tenant: `overview, revenue, orders, low_stock, products, support`; period `today|7d|30d` (`Modules/Dashboard/App/Services/DashboardService.php:18`). Reports types: `revenue, orders, inventory, coupons, payments, shipping, products, users, refunds, profit`.
- JWT ttl is now 60 min / refresh 14 d on the sibling backend — keep admin's proactive refresh scheduler unchanged.
- Admin repo carries a live Google Maps key in both env files — do **not** copy it.
- `Cart` and `Wishlist` tenant route files are empty — no features.

---

## Phase 0 — Bootstrap (copy the admin skeleton)

**Strategy:** copy tooling + `core` + `shared` + `layout` + `styles` + `testing` wholesale; copy `src/app/features/*` **per feature, per phase** (copying all 60 and pruning would leave the build red for weeks because ~25 features import `TenantLookup`/`TenantsApiService`).

### Copy verbatim (ADMIN → TARGET)
`.editorconfig`, `.prettierrc`, `.prettierignore`, `.vscode/{settings,extensions}.json`, `tsconfig*.json`, `src/main.ts`, `src/index.html` (retitle), `src/styles.scss`, `src/styles/**`, `src/app/{app.config.ts,app.ts,app.html,app.css,app.spec.ts}`, `src/app/core/**`, `src/app/shared/**`, `src/app/layout/**`, `src/app/dev/**`, `src/testing/**`, `public/favicon.ico`, `scripts/*.mjs`, `src/app/features/{auth,profile,forbidden,not-found,relationships}`.

### Adjust while copying
| File | Change |
|---|---|
| `package.json` | rename; `"packageManager": "bun@1.x"`; scripts `gen:types`/`gen:types:check`/`i18n:merge` run via `bun scripts/...`; keep all deps (incl. `@angular/google-maps` — `location-picker` is used by branches) |
| `angular.json` | rename project key + both `buildTarget`s; `cli.packageManager: "bun"`; keep budgets, `allowedCommonJsDependencies`, test `setupFiles` |
| `.gitignore` | keep admin's; replace the in-repo reference lines with a comment that backend/Tagus are **siblings**; keep `.claude-flow/` |
| `src/environments/environment.ts` | `apiBaseUrl: '/api/tenant/v1'`, `googleMapsApiKey: ''` |
| `src/environments/environment.development.ts` | `apiBaseUrl: 'https://app-cart-join.mahmoud-khairy.com/api/tenant/v1'` (open question Q3), `googleMapsApiKey: ''` |
| `core/auth/token.storage.ts` | key `'admin.auth.credential'` → `'tenant.auth.credential'` |
| `core/auth/auth.models.ts` | `LoginResponse { tenant_admin: TenantAdmin, token, expires_in_minutes }`; verify `ProfileUpdateRequest` against `Modules/Auth/App/Http/Requests/Tenant/AuthUpdateTenantAdminRequest.php` |
| `core/auth/auth.service.ts` | read `response.tenant_admin` (login, get-info, update-info) |
| `core/auth/session.store.ts` | `admin` signal → `tenantAdmin` (typed `TenantAdmin` from `@domain/models/tenant-admin.model.ts`); grep-replace `session.admin()` across core/layout/shared (~15 sites) |
| `core/authorization/permission.service.ts` | type on the tenant role model + generated `TenantRolePermissionType`; logic unchanged |
| `testing/session.stub.ts` | build a `TenantAdmin` (`tenant_id:1, role_id:1, is_owner:0, role:{permission_type:2, permissions}`) + `ownerSession()` |
| `domain/models` | copy only what Phase 1 needs: `dropdown-option`, `tenant-admin`, `tenant-role`, `tenant`, `tenant-branch` |

### Do NOT copy
`node_modules`, `dist`, `.angular`, `package-lock.json`, the in-repo `Laravel-…`/`tagus` folders, scratch files (`findings.md`, `progress.md`, `prompt.md`, `task_plan.md`, `MEMORY.md`, `relationship-*.log`), `.specify/`, `specs/`, `.claude-flow/` (also nested inside some feature folders), `admin-dashboard-frontend-documentation/`, and admin-only features: `admins`, `roles`, `tenants` (list/form — only its owners/working-hours pages get mined), `tenant-settings`, `platform-settings`, `feature-flags`, `vendors`, `vendor-admins`, `vendor-roles`, `vendor-documents`, `cms-moderation` (replaced by editing CMS), `geo` (only the cascade dropdown is reused), `jobs` (decide in Phase 9).

### Generator rewrite — `scripts/generate-backend-types.mjs`
1. Backend root resolution: `--backend <path>` > `BACKEND_REPO_PATH` env > `../Laravel-Multitenancy-Ecommerce-Single-DB` (sibling default) > `./Laravel-Multitenancy-Ecommerce-Single-DB`. Print resolved path + backend commit (read `.git/HEAD` → ref file) into the generated banner.
2. Read `Modules/*/config/tenant_acl.php` instead of `acl.php`.
3. Parse the three ACL shapes (A regex; B expand `array_map` prefix + trailing string-array literal; C quoted-key-with-dot-whose-value-has-`name`, only in files with zero shape-A hits). Fail if any emitted key ends with `.`.
4. `ENFORCED_UNCATALOGUED = ['currencies.show']` → emitted into `PermissionKey` under a comment, plus exported `UNCATALOGUED_PERMISSION_KEYS` so the role matrix excludes them; `--check` fails when one becomes catalogued.
5. Enums unchanged (all modules, collision prefixing kept). Run `bun run gen:types` → `src/app/domain/enums/*.ts` + `src/app/core/authorization/permission-keys.ts`.

### Surface-inversion edits in copied code
- **Delete** `shared/utils/tenant-lookup.ts` (+spec). Any ported feature that imports it fails to compile — intended.
- `shared/utils/entity-destinations.ts`: drop `tenants/admins/vendors/vendorAdmins`; add `myStore`, `tenantBranches`, `tenantAdmins`, `tenantRoles` (grow per phase).
- Replace `tenantId` fixtures in shared specs (`filter-bar`, `detail-tabs`, `related-list`, `list-page`, `list-query-reset`) with a neutral filter.
- Add a type-level ban in `shared/utils/list-query.ts`: `ListQuery` filters may not contain `tenantId`/`tenant_id`.
- `core/interceptors/no-tenant-header.spec.ts`: keep, retarget to tenant services. Add `no-tenant-scope.spec.ts` (globs every `*-query.util.ts` and `*-payload.ts`; asserts no `tenantId`/`tenant_id`).
- `core/i18n/catalogue.spec.ts`: keep parity + no-identical-Arabic invariants; delete admin-only blocks (platform settings sections, feature-flag keys).
- Layout: `dashboard-layout` gains a suspension-banner slot (fed in Phase 2 by `GET /me/suspension-state`).

### Docs to create (only these)
- `CLAUDE.md` — tenant variant of admin's: guard `tenant-api`, base `/api/tenant/v1`, **rule 1 inverted** (never send `tenant_id`/`tenantId`/`X-Tenant-ID`; scope is the JWT), 404/403 rules unchanged, codegen reads `tenant_acl.php` from the sibling backend, Bun commands, ADMIN repo path as the design/pattern reference, `tenant_admin` login key, ACL-shape + uncatalogued-key notes.
- `README.md` — setup (`bun install`, sibling backend, `bun run gen:types`), scripts, structure.
- `tenant-dashboard-frontend-documentation/` — `README.md`, `frontend-implementation-plan.md` (this plan), `design-system.md` (copied, paths updated), `features/` (filled per phase), `.i18n-fragments/`, `backend-patches/`.

### i18n
Copy from admin `public/i18n/{en,ar}.json` only shared namespaces: `actions app appearance auth dialog errors nav page passwordPolicy profile table filters status paginator export validation loading entitySelect locationPicker pickers workingHoursEditor settingsForm morphActor contentViewer uploads relationships`. Rewrite `nav.*`. Every later feature ships a `.i18n-fragments/<feature>.json` (`{en:{…}, ar:{…}}`, seeded from admin's namespace) merged with `bun run i18n:merge`.

**Phase 0 exit: ✅ delivered.** `bun install`, `bun run gen:types`, `bunx ng test` (493 passing) and
`bunx ng build` all green, with auth, profile, forbidden and not-found routed.

Deviations from the plan as written, all forced by the backend and all documented in `CLAUDE.md`:

- **Login returns no role at all**, not merely no permission list — `Tenant\AuthService::login`
  eager-loads nothing and `TenantAdminResource` wraps `role` in `whenLoaded()`. `AuthService.login()`
  now chains `/auth/get-info`, and `TenantAdminListItem.role`/`.tenant` became optional.
- **`BaseTenantRoleResource` omits `permissions`**, so a CUSTOM role cannot know what it grants.
  Added `SessionPermissionsHydrator` (best-effort `GET /tenant-roles/{id}`) and made
  `PermissionService.has()` permissive while the list is unknown, with `isAuthoritative()` to report
  the state. See `backend-patches/`.
- **Three auth paths differ** from the admin surface (`/change-password`, `/auth/update-fcm-token`,
  `DELETE /auth/account`) and `get-fcm-token` does not exist, so the Devices page was removed —
  it had no endpoint to render.
- **`tenant_acl.php` has three shapes**, not one; the generator parses all three and fails loudly on
  a fourth rather than emitting a truncated key.
- **Geo is auth-only** on this guard despite having ACL keys, so geo lookups must not be gated.
- Added `no-tenant-scope.spec.ts`, which scans the whole source tree for tenant-scope leaks rather
  than relying on review.

---

## Phase 1 — Auth, profile, layout, nav  ✅ delivered

| Feature | Backend | Clone from | Diffs |
|---|---|---|---|
| auth | `Modules/Auth/routes/tenant-api.php` | `features/auth` | `tenant_admin` key; three paths differ; login chains get-info |
| profile | same | `features/profile` | **Devices page removed** — no `get-fcm-token` on this guard |
| layout/nav | — | `layout/**` | `nav.config.ts` rewritten; grows one group per phase so no link dead-ends |

The header does **not** show the store name: `/auth/get-info` loads only `role`, so
`tenantAdmin().tenant` is absent. Phase 2 sources it from `GET /me` instead.

**Nav sections → items (route → permission key).** Only the Dashboard entry ships today; each group
below is added by the phase that builds its routes, so the sidebar never offers a dead link.
- **Dashboard** `/dashboard` → `dashboard.show`
- **My Store**: profile `/my-store` → `my-tenant-management.show`; branches `/tenant-branches`; working hours `/my-store/working-hours` → `…update-working-hours`; owners `/my-store/owners` → `…update-owners`; storefront settings → `storefront.settings.manage`; home layout → `storefront.home.manage`; store settings `/settings` → `settings.show`; invoice settings → `invoice-settings.manage`; return policy → `return_policy.manage`; review settings → `review_settings.manage`
- **Team**: roles `/tenant-roles` → `tenant-roles.show`; admins `/tenant-admins` → `tenant-admins.show`
- **Catalog**: products → `catalog.products.show`; attributes → `catalog.attributes.manage`; categories, brands, taxes, banners → `<x>.show`; product prices → `pricing.product-prices.show`; price lists → `price_lists.show`; user groups → `user_groups.show`
- **Inventory**: locations, balances, adjustments, movements → `inventory.<x>.show`
- **Customers & Vendors**: customers `/users` → `users.show`; vendors `/tenant-vendors` → `tenant-vendors.show`; vendor addresses (verify controller key); payout accounts → `vendor-payout-accounts.show`
- **Commerce**: orders, returns, refunds, payments, payment gateways, invoices, credit notes, shipments, shipping zones, shipping providers, rate quotes → each `<x>.show`
- **Marketing**: coupons, promotions, flash sales, gift cards, gift-card policies, loyalty program/accounts/adjustments, wallet accounts/adjustments/reconciliation, recommendations
- **Finance**: commissions → `commission.show`; rules → `commission.manage`; adjustments → `commission.adjust`; settlements, payouts, settlement settings
- **Content**: CMS pages/blocks/menus, FAQs, FAQ categories, SEO, reviews, questions
- **Operations**: support tickets, webhooks, deliveries, audit logs, notifications (no key), search query log, reports → `reports.show`, reference data (configs/colors/tags/import-templates/currencies)

---

## Phase 2 — Dashboard, My Store, Team  ✅ delivered

| Feature | Backend | Clone from | Diffs | Perms |
|---|---|---|---|---|
| dashboard | `Modules/Dashboard/routes/tenant-api.php` | `features/dashboard` | widget keys `overview, revenue, orders, low_stock, products, support`; drop vendor-approvals/payment-health/top-tenants tiles; add revenue trend + low-stock table | `dashboard.show` |
| my-store (**new**, singleton) | `Modules/Tenant/routes/tenant-api.php` | `features/tenants` pages `tenant-form` (edit), `tenant-working-hours`, `tenant-owners`; components `working-hours-summary`, `tenant-owners-summary` | `GET/PUT /me`, `POST /me/update-working-hours`, `POST /me/update-owners`, `GET /me/suspension-state` → layout banner; no list/create/id | `my-tenant-management.*` |
| tenant-branches | same | `features/tenant-branches` | drop `tenant/{id}` list, `tenant_id` payload, tenant column; keep `location-picker` | `my-tenant-management.{show,store,update,destroy}` |
| tenant-roles | `Modules/TenantAdmin/routes/tenant-api.php` | `features/tenant-roles` | catalog `GET /permissions` (was `/tenant-permissions`); `permission-matrix` excludes `UNCATALOGUED_PERMISSION_KEYS`; add `list-dropdown`/`all` | `tenant-roles.*` |
| tenant-admins | same | `features/tenant-admins` | drop `tenant/{id}` + `restore-account`; keep `deactivate`, async export/import/validate; `is_owner` badge; block self-deactivate | `tenant-admins.*` |

## Phase 3 — Catalog  ✔ delivered

Products (with variants, images, publish/unpublish and a synchronous export),
attributes with their groups and values, categories, brands, taxes, banners,
inventory (locations, balances, adjustments, movements), product prices, price
lists and customer groups.

Findings:

- **The tenant product surface is much larger than the admin one**, which has only the
  five CRUD routes. Variants, images, publish, dropdown, export and import are all
  tenant-only, so products were a port of the base plus substantial new work.
- **Variant prices arrive as numbers, not strings.** `ProductVariantResource` casts each
  with `(float)`, unlike every other money field in the API. Documented on the model;
  they are rendered as received and never summed.
- **Brands have no `list-dropdown`** here, so the brand picker reads the list and
  projects it (`BrandsApiService.optionsSource`).
- **None of the four reference features has an export**, though all four do on the admin
  surface.
- **The category tree takes no argument.** The admin endpoint requires `tenant_id` and
  500s without it, so that screen gates on a tenant picker; here the tree loads straight
  away.
- **Geo has no detail page**, so countries, states and cities render as labels rather
  than links that would 404.
- **`catalog.products.publish` is catalogued but unused** — the publish routes are gated
  on `catalog.products.update`, so gating the button on the publish key would hide it
  from everyone the backend would actually let through.
- **All three attribute resources share one key**, `catalog.attributes.manage`, reads
  included.
- **The four inventory endpoints disagree on the page-size parameter**: locations
  read `per_page`, the other three read `perPage`. Sending the wrong one is
  silent, so each resource has its own parameter builder.
- **Inventory location names nest the locale under the field** (`name: { en, ar }`),
  the inverse of every other translatable form here. The usual shape is a 422.
- **Adjustments have no update and no delete route**, so there is no edit screen.
  A mistake is corrected by posting the opposite adjustment.
- **Nothing in inventory is sortable**, and `dateRange` is whitelisted on eight
  indexes across the phase but rendered on none — no shared date-pair control
  exists yet.
- **A variant is reached only through its product.** No endpoint lists variants
  across products, so the three screens that need one share
  `app-variant-picker`, a two-step control.
- **`is_active` on a product price is readable and filterable but not writable.**
  Neither request accepts it and there is no toggle route, so the form renders no
  switch.
- **Price lists and customer groups answer creates with a message, not the
  record**, so a create returns to the list rather than opening what was made.
- **Saving price-list items is a sync, not a patch.** An item left out is an item
  deleted, which the editor says plainly.
- **`StoreProductPriceRequest` does not scope `variant_id` to the acting store.**
  Recorded in `backend-patches/`; the dashboard's picker only ever offers the
  store's own variants, but the endpoint is what has to enforce it.

### Original plan for the phase

| Feature | Backend | Clone from | Diffs |
|---|---|---|---|
| products | `Modules/Product/routes/tenant-api.php` | `features/products` | + publish/unpublish, sync `GET /export`, `POST /import`; **new** detail tabs Variants (index/generate/update/destroy) and Images (presigned upload/reorder/delete) |
| attributes (**new**) | same | `brands` blueprint ×3 in `features/attributes` | groups → attributes → values; single key `catalog.attributes.manage` |
| categories / brands / taxes / banners | respective `routes/tenant-api.php` | same-named admin features | drop tenant column/filter/payload; PATCH toggle; categories keep tree |
| inventory | `Modules/Inventory/routes/tenant-api.php` | `features/inventory` (balances) | **new** locations CRUD, adjustments index/store/show, movements |
| product-prices (**new**) | `Modules/Pricing/routes/tenant-api.php` | `brands` blueprint | apiResource |
| price-lists, user-groups | `Modules/PriceList/routes/tenant-api.php` | same-named | drop tenant; items/members tabs |

## Phase 4 — Customers & marketplace  ✔ delivered

Customers, vendors, vendor addresses and vendor payout accounts.

Findings:

- **`isActive` is a customer filter here and not on the admin surface**, and
  `userGroupId` is the reverse. Both differences live in one hand-written
  `indexFilters()` method, so filtering customers by group is not possible from
  this dashboard even though customer groups are a tenant feature.
- **No `restore-account` route.** A customer who deleted their own account
  cannot be brought back from the store's dashboard. The date is still shown, so
  the state is visible; the button is not.
- **A customer's username cannot be changed** — the update request's rule is
  commented out in the backend, so the field is read-only on edit.
- **`GET /users/tenant/{tenantId}` exists and is useless**: it 404s unless the
  id is the acting store's. Not wrapped, because calling it would mean a tenant
  id on the wire for nothing.
- **The vendor status machine is enforced with a 422, not a 404.** The five
  legal edges are mirrored in `tenant-vendor.model.ts` so the dashboard offers
  only moves that can succeed; the server still wins if the two disagree.
- **Each vendor status move has its own permission key**, so a role can suspend
  without being able to approve. The detail page intersects legality with the
  role rather than showing four buttons.
- **Rejected is terminal.** Nothing leads back out of it, which the screen says
  rather than leaving the operator to discover.
- **Vendor addresses have no ACL key** and ride on `tenant-vendors.show`; payout
  accounts have one of their own. That resolves the open question about them.
- **Payout account references arrive masked** and no route unmasks them, which
  the screen states once at the top.

### Original plan for the phase

`users` (drop `tenant_id`; toggle, dropdown, async export/import) · `tenant-vendors` (index/show + approve/suspend/reject/pending/commission) · `vendor-addresses`, `vendor-payout-accounts` (read-only). Clone from same-named admin features.

## Phase 5 — Commerce
`orders` (+status/cancel/notes, sync export) · `returns` (+approve/reject/mark-received/restock/refund; **new** return-policy page) · `refunds` (+preview/store under `/orders/{id}/refunds`, settle/withdraw) · `payments` (+proof/approve/reject) + **new** `payment-gateways` CRUD · `invoices` (+cancel/pdf) + **new** `credit-notes` + **new** `invoice-settings` (settings-form) · `shipments` (+update/tracking/events, labels tab) · **new** `shipping` zones→methods→rates as nested detail tabs · `shipping-providers` (+enable/activate/deactivate/credentials, rate quotes).

## Phase 6 — Marketing
`coupons` (+redemptions tab, throttled export) · **new** `promotions` (apiResource + activate; clone flash-sales) · `flash-sales` (+products tab) · `gift-cards` (**new** issue, show by uuid, suspend/cancel/adjust, policies editor, liability, exports) · `loyalty` (**new** program editor + versions/lifecycle, tiers, accounts, adjustments approve/reject, reports) · `wallet` (**new** ledger, adjustments, freeze/unfreeze/close, reconciliation, exports) · **new** `recommendations` (exclusions, pins, performance).

## Phase 7 — Finance
`commissions` (+capture/preview) + **new** `commission-rules` CRUD + activate/deactivate + adjustments · `settlements` (+generate/approve/dispute/resolve/adjust/export) · `payouts` lifecycle (process/paid/fail/hold/release/cancel/retry) · `settlement-settings`.

## Phase 8 — Content
**new** `cms` editing (pages CRUD + publish/archive/status with `ngx-quill`; blocks; menus) from `cms-moderation` list/detail · `faqs`/`faq-categories` (+reorder/toggle) · `seo` (redirects CRUD, meta editor, settings, sitemap regenerate) · `storefront` settings + home-config editors · `reviews` (+approve/reject/respond, review-settings) + **new** `questions` (publish/answer).

## Phase 9 — Ops
`support-tickets` (+update) · `webhooks` (**new** CRUD + rotate-secret/test; deliveries retry) · `audit-logs` · `notifications` · `settings` (singleton + export; from admin's `tenant-settings` editor) · `search-query-log` · `reports` (10 types, export job polling) · reference data (`configs`, `colors`, `tags`, `import-templates`, `currencies`, area cascade) · decide on porting `jobs` job-center.

## Phase 10 — Hardening
Light/dark/RTL/mobile pass on every screen; `no-tenant-scope.spec` green; bundle budgets; per-feature docs; drop `UNCATALOGUED` entries once backend patches land; a11y sweep.

---

## Reuse summary

| Tier | Features |
|---|---|
| Near-verbatim | auth, profile, categories, brands, taxes, banners, coupons, faqs, faq-categories, users, price-lists, user-groups, tenant-vendors, vendor-addresses, vendor-payout-accounts, audit-logs, search-query-log, support-tickets, notifications, reports, dashboard shell, reference data |
| Moderate (extra verbs / removed sub-routes) | tenant-branches, tenant-roles, tenant-admins, products, orders, returns, refunds, payments, invoices, shipments, shipping-providers, flash-sales, commissions, settlements/payouts, reviews, seo, storefront-settings, settings, webhooks, inventory |
| New on tenant surface | my-store, product variants/images, attributes, product-prices, inventory locations/adjustments/movements, promotions, gift-card ops, loyalty program/tiers/accounts, wallet ops, recommendations, payment gateways, credit-notes, invoice-settings, return-policy, review-settings, shipping zones/methods/rates, commission rules, settlement generate/settings, cms editing, questions |

Per-feature Definition of Done = admin's CLAUDE.md §"Definition of done" with the tenant inversion: no `tenant_id`/`tenantId`/`X-Tenant-ID`; paths + verbs verified against `Modules/<M>/routes/tenant-api.php`; permission keys imported from generated `permission-keys.ts`; enums from `@domain/enums`; `.i18n-fragments/<feature>.json` merged; service spec + list/form component specs.

## Verification (every phase)

```bash
bun run gen:types:check
```
```bash
bun run test
```
```bash
bunx ng build
```
Plus manual login against the dev tenant API with a tenant-admin account (Q3): 403 toasts without logout on a CUSTOM role; 404 renders not-found on foreign ids; light/dark/RTL on mobile + desktop. Never run `ng serve`/build unless asked.

## Open questions / risks

| # | Item | Handling |
|---|---|---|
| Q1 | `currencies.show` enforced but uncatalogued | generator allowlist; propose `Modules/Currency/config/tenant_acl.php` patch in `backend-patches/` |
| Q2 | Storefront ACL shape C — does backend's `getAllPermissions()` merge it? If not, CUSTOM roles can never get `storefront.*` | verify in Phase 2; matrix renders whatever `GET /permissions` returns |
| Q3 | Dev API host assumed `https://app-cart-join.mahmoud-khairy.com/api/tenant/v1`; need a tenant-admin test credential | confirm before Phase 1 manual check |
| Q4 | Sibling backend (ddd04e02) vs admin's in-repo copy (ca0d4370) | sibling is source of truth; `gen:types:check` gates drift |
| Q5 | Keys with no dedicated ACL entry (`vendor-addresses`, `questions`, branch verbs) | read each controller's middleware before assigning nav permission |
| Q6 | Tagus source only needed if a new screen has no admin analogue | compose from ported `shared/components` |
