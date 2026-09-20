# Shared UI/UX polish, motion and relationship navigation

Applies to the implemented dashboard and every future feature. This is an incremental
presentation refinement: existing Angular templates, signals, permissions, navigation, form
contracts, and services remain the implementation to reuse. Do not paste a parallel component
or add a second styling framework.

The design reference is the **platform admin dashboard**
(`../Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend`), which already contains the
Tagus port; its own `features/ui-ux-polish.md` (findings A1–A12) is the standard this
application is being brought up to. Tagus itself is consulted only where the admin dashboard
has no analogue.

## App-wide design audit (2026-09-20)

Inventory: 53 route groups in 52 feature folders, 241 component files, 50 shared components,
173 SCSS files. Every screen was scored against its closest admin-dashboard reference.

### What was already clean

The token and motion layers are in better shape here than the admin dashboard was before its
own pass. A repo-wide sweep of `features/`, `shared/` and `layout/` SCSS found:

| Check | Result |
|---|---|
| Raw hex literals | **1** (`product-form.component.scss:100`, an image-overlay `#fff`) |
| Raw `rgba()` | **1** (same overlay) — plus 5 in `auth-alert`, shared with admin |
| `transition: all` | **0** |
| Tagus `var(--transition)` (500 ms) | **0** |
| Ad-hoc `Ns ease` durations | **1** (the auth spinner, correctly reduced-motion guarded) |
| `single-stats-box` hand-written markup | **0** |
| `badge text-bg-*` Bootstrap pills | **0** |

Admin findings **A1, A2 (mostly), A4, A5 (mostly), A7, A8** are therefore already closed here.
The shared layer is structurally sound: 83 files compose `app-data-table`, 63 `app-filter-bar`,
110 use the shared empty/error/not-found states, and `app-data-table` already supports the
`rows`, `rowClass`, `compact` and `reference` capabilities admin added in A3/A6.

**The defects are elsewhere**: three links that 404, a missing Arabic font, a shared layer that
has drifted a few commits behind admin, and a long tail of un-passed feature pages.

### Tier 0 — defects that break the running app (not polish)

| # | Finding | Evidence |
|---|---|---|
| T0-1 | **Three list `reference` columns build URLs that 404.** Each column keys the link on the row's numeric `id` while the route and API key on something else. The same components' own `editLink()` methods use the correct key, so the two affordances in one row disagree. | `loyalty-views.ts:208` → `/loyalty/tiers/{id}` vs route `:publicId` (`tenant-api.php` `whereUuid`); `wallet-views.ts:300` → `/wallet/reconciliation-cases/{id}` vs `public_id`; `settlement-views.ts:175` → `/settlement-settings/{id}` vs the route's `:vendorId` |
| T0-2 | `entityCommands()` accepts **numbers only**, so the three fixes above cannot be expressed without widening the primitive. | `shared/utils/entity-destinations.ts:71-78` |
| T0-3 | `ENTITY_DESTINATIONS['commission-adjustment']` points at `/commission-adjustments`, which has **no `:id` route**. Dead today (no consumer), but it is a loaded gun for the Phase 2b sweep. | `commissions.routes.ts:106` group has only `path: ''` |
| T0-4 | Support-ticket detail's whole moderation card (status / priority / response / Save) carries **no `*appHasPermission`**, while the backend gates on `support-tickets.update`. A `show`-only role gets a full editor that 403s on submit. | `support-ticket-detail.component.html:138-235`; `SupportTicketController.php:34` |

### Tier 1 — shared layer drift (highest leverage)

Measured by `diff -rq` across `shared/components/**`, `layout/**` and `styles/*.scss`.
The tenant component code is generally **ahead** of admin (accessibility, i18n, focus
management, recursive nav — see "do not sync backwards" below). The regressions are
concentrated in global typography, tokens and print.

| # | Finding | Blast radius |
|---|---|---|
| T1-1 | **Arabic typography is entirely absent.** Admin ships `@fontsource/ibm-plex-sans-arabic` plus an `--appFontSans` / `--appFontDisplay` / `--appFontArabic` layer and an `html[lang='ar']` re-point (declared on `<html>` so Material's `--mat-*-font` tokens resolve), Arabic `line-height: 1.7`, heading-serif drop and `letter-spacing: 0`. The tenant repo has **none of it and does not even depend on the font**: Arabic body text renders in Public Sans and Arabic headings in Fraunces, a Latin serif with zero Arabic glyphs, so every Arabic heading falls back to an arbitrary system face. | **every page in the `ar` locale** |
| T1-2 | Lifecycle tokens missing: `--appInfoColor` / `--appProgressColor` / `--appCautionColor` + soft tints (light and dark), `--appHoverSurfaceColor`, and the dark-theme `--infoColor` fix (the tenant dark theme still paints the light-theme sky blue on a dark canvas). | token file; feeds T1-3 and T1-4 |
| T1-3 | `app-status-chip` has 5 tones; admin has 8 (`info`, `progress`, `caution`). A tenant workflow enum with more than five stages collapses distinct states onto one teal `neutral` pill. | **206 files** |
| T1-4 | No resting `tbody tr:hover` tint, and the clickable-row affordance is a bare background swap in `data-table.component.ts` with **no `:focus-visible` parity and no RTL mirror**. Admin uses a 3px inset primary rule plus a stronger tint, with both. | **83 files** |
| T1-5 | `data-table`'s `INTERACTIVE_SELECTOR` omits `app-entity-link`, `.mat-mdc-select` and `[mat-menu-trigger]`, so clicking an inline entity link inside a clickable row can double-navigate. Admin also has a `getSelection()` guard (selecting cell text does not navigate) and Ctrl/Cmd-click to open in a new tab. | **83 files** |
| T1-6 | **No `@media print` block at all**, although this app ships an invoice detail screen. Printing an invoice prints the sidebar, header and customizer. | invoice detail |
| T1-7 | `filter-bar` search focus tints only the border; admin adds the `3px` soft halo that the boxed form fields use. Form-field focus is a hard `outline: 2px solid` rather than admin's split `.mat-focused` / `:has(:focus-visible)` ring. | 63 files / every form |

**Do not sync backwards.** The tenant shared layer is *ahead* of admin on: `action-button`
`loading`, `export-button` `fileExtension`, host-driven `aria-describedby`/`aria-label` across
five field components, `translatable-input`'s invalid-locale `ngDoCheck`, `related-ids-table`
references, `error-page` `fullscreen`, `cdkFocusInitial` in both confirm dialogs, the corrected
`_rtl.scss` glyph mirrors (admin's `ri-arrow-left-line` mapping is still wrong), the route-focus
announcer, the customizer focus trap, sidebar `inert` + mobile scrim + recursive `NavNode` tree,
and `page-header`'s `<h1>` + duplicate-crumb collapse. A naive port from admin would regress all
of these.

**Legitimately tenant-only** (never port from admin): the `TenantScopeService`, `tenantId`
filter key, scoped-tenant chip, `.tenant-scope` header pill and `layout/tenant-scope-picker/` —
all forbidden by hard rule 1. `layout/suspension-banner/` is tenant-only and correct.

### Tier 2 — relationship navigation (Phase 2b)

**Must related-data references be clickable? Yes — wherever a real, permitted destination
exists.** Full inventory in [relationship-links.md](relationship-links.md).

Summary of the sweep across all 52 feature folders:

| Verdict | Count | Meaning |
|---|---|---|
| ALREADY DONE | 38 | correctly linked via `app-entity-link` or a `reference` column |
| **LINK IT** | 24 | destination and id both exist today — frontend-only fix |
| **WRONG ROUTE** | 3 | links to a 404 (Tier 0) |
| NEEDS BACKEND ID | 21 | a name is shown but the resource omits the id |
| CORRECTLY TEXT | 34 | no tenant-side destination — platform admin, vendor admin, geo, currency, snapshot, or unknown morph |

Three destination keys are missing from `ENTITY_DESTINATIONS` although the routes exist:
`user-group` (`/user-groups/:id`), `cms-page` (`/cms-pages/:id/edit`), `faq-category`.

### Tier 3 — feature pages not yet passed

Orders, returns, payments, invoices, shipping, customers, reviews, catalog and marketing were
passed in earlier sessions. The remaining folders carry 64 findings; the structural ones:

| # | Finding | Pages |
|---|---|---|
| T3-1 | **7 hand-rolled `<table>` elements** survive admin's A6 migration ("no hand-rolled table remains under `src/app/features`"). Each has a `min-width` that forces horizontal scroll at 375 px instead of the shared table's stacked-card collapse. | dashboard ×2, report view, reference data ×2, user-group members, inventory adjustment detail, webhook delivery attempts (a card stack) |
| T3-2 | **16 lists use 2–5 inline text `mat-button` row actions** where 37 other tenant lists use the `dot-btn` + `mat-menu` row menu. The action column out-widths the data and wraps at 375 px. | CMS ×3, FAQs ×2, SEO redirects, commissions ×4, settlements ×3, wallet ×2, loyalty ×3 |
| T3-3 | **No field-level 422 rendering** in the 12 CMS / FAQ / SEO / storefront pages, nor in store settings, the user-group form or the tenant-vendor commission editor. A 422 surfaces only as the page-level alert. | 15 forms |
| T3-4 | Three ported shared components have **zero consumers**: `app-settings-form` (store settings and both settings screens are raw `input-control` grids), `app-money-input` (8 raw money fields), `app-content-viewer` (no CMS detail screen exists to render a rich body). | — |
| T3-5 | Locale sections hand-rolled twice (`formGroupName="en"` then `"ar"`) with hardcoded `dir` instead of `app-translatable-input`, which 11 other tenant forms use. | 4 CMS/FAQ forms |
| T3-6 | Raw ISO-8601 strings rendered into `app-info-card` (`2026-09-20T14:03:11+00:00` on screen, no locale, no `bdi`). `webhook-detail` contradicts itself — its own table formats correctly. | 5 detail pages |
| T3-7 | `--dangerColor` / `--successColor` (the Bootstrap validation-copy roles) used for status and destructive buttons — admin finding **A2**, which `_tokens.scss` explicitly forbids. | inventory ×5 |
| T3-8 | `[compact]` and `[pageSizeOptions]` missing on **17 lists** while 36 others set them, so row density visibly changes between nav groups. | 7 admin + 10 finance lists |
| T3-9 | No `@media (max-width: 767px)` block anywhere in notifications / webhooks / support-tickets, and `minmax(320px, 1fr)` grids overflow inside a card at 375 px. | 3 features + 3 detail grids |
| T3-10 | No long-content truncation anywhere: a long subscriber URL, notification body, ticket subject, commission reason or FAQ question stretches its column and sets the row height. | 7 list surfaces |
| T3-11 | Write surfaces injected **below** the list/detail table instead of a route or dialog — 8 reason forms with no focus trap, no Escape and no focus restore, appearing below a 15-row table so the operator loses the row they clicked. | settlements, commissions, SEO, FAQs, wallet ×2, loyalty ×2 |
| T3-12 | **No record detail screen for any CMS or FAQ resource** although `GET /{id}` exists for all five. Rich HTML bodies are never rendered — the list shows a regex-stripped 120-char excerpt. Breaks the CLAUDE.md "every record detail page uses `app-detail-tabs`" rule. | 5 resources |
| T3-13 | Read-only permission matrix renders a **disabled checkbox for every key in the catalogue**, not just the granted ones — a wall of greyed-out boxes on a read screen. | tenant-role detail |
| T3-14 | 13 detail pages never bind `[refreshing]`, so an in-place action collapses the whole page to a loading block and the operator loses scroll position. | 13 pages |

### Backend gaps (proposed additive changes)

All additive and non-breaking; none changes an enum or ACL key, so `gen:types` output is
unaffected. Full list in [relationship-links.md](relationship-links.md); the ones that unblock
the most UI:

| Gap | Backend change | Unblocks |
|---|---|---|
| BG-1 | `Tenant\SettlementResource`, `PayoutResource`, `SettlementSettingResource`, `OrderItemCommissionResource`, `CommissionAdjustmentResource` emit a bare `vendor_id` (a `vendors.id`, not the `tenant_vendors.id` the route takes) | every vendor cell in settlements/commissions reads `#37`; 6 link sites |
| BG-2 | `Tenant\TenantBranchResource` and `Tenant\UserResource` omit `created_by`/`updated_by` (the Admin variants emit `{id, name, type}`) | 4 audit rows render a permanent dash; `tenant-branch.model.ts:113` types them as always-present — a live model/wire mismatch |
| BG-3 | Inventory balance / movement / adjustment-item resources emit `variant_id` with no `product_id` | 4 product link sites |
| BG-4 | `Tenant\OrderReturnController` loads `['items','shipments','statusHistory']`, so `ReturnItemResource`'s `whenLoaded('orderItem')` block never ships (Admin already loads `items.orderItem`) | returned-product name and link on every return |
| BG-5 | `UserGroupController::getMembers` returns a **raw `LengthAwarePaginator`** — no resource, no collection — so no `Paginated<T>` can be built | forces the two bare prev/next buttons on user-group members |
| BG-6 | `WalletAdjustmentController::index` and `WalletReportingController::cases` don't whitelist `walletAccountId` although both filters implement it | two related tabs on wallet-account detail |
| BG-7 | `Tenant\UserController::indexFilters` doesn't whitelist `userGroupId` although `UserFilter` implements it | the user-group → Users related tab (admin's UG-OPEN-1) |
| BG-8 | `SearchQueryLogFilter::dateRange` and `AuditLogFilter::dateRange` are implemented and forwarded; both frontend filter models omit them with comments that wrongly claim they are unavailable | date filtering on two logs |
| BG-9 | `InvoiceFilter` has no `userId()`, but `invoice-filters.model.ts:62` specs one | a customer → Invoices tab cannot be registered; the frontend spec is currently unbacked |

## Execution log

### Tier 0 + Tier 1 (2026-09-20)

| Item | What landed |
|---|---|
| T0-1 / T0-2 | `entityCommands()` takes an `EntityId` (`number \| string`) and still refuses an empty or blank key. The three `reference` columns now key on `public_id` (loyalty tier, wallet case) and `vendor_id` (settlement setting), matching each component's own `editLink()`. |
| T0-3 | `commission-adjustment` removed from the registry, with a comment recording why. |
| T0-4 | Support-ticket moderation card gated on `support-tickets.update`; the Back action moved outside the gate so a read-only role keeps it. |
| T1-1 | `@fontsource/ibm-plex-sans-arabic` added and wired in `angular.json`; the `--appFontSans`/`--appFontDisplay`/`--appFontArabic` layer, the `html[lang='ar']` re-point and the Arabic text metrics ported from the admin dashboard. |
| T1-2 / T1-3 | Lifecycle tones (`info`/`progress`/`caution` + tints, light and dark), `--appHoverSurfaceColor`, the missing dark `--infoColor`, and the three matching `app-status-chip` variants. |
| T1-4 | Global resting `tbody tr:hover` tint; the clickable-row treatment gains a stronger tint, an inset primary rule on the reading edge, `:focus-visible` parity and an RTL mirror. |
| T1-5 | Row clicks yield to `app-entity-link`, `.mat-mdc-select` and `[mat-menu-trigger]`, and to a live text selection; Ctrl/Cmd-click opens in a new tab. |
| T1-6 | `@media print` block so the invoice detail prints as an A4 document. Adapted rather than copied: this surface has no `.invoice-parties` masthead, so `app-detail-header` becomes the masthead and the billing/issuer snapshots are the parties block. |
| A8 (missed by the original sweep) | Six Tagus 500 ms `var(--transition)` rules were hiding in inline component `styles:` blocks, which a `*.scss` grep does not reach. All six moved onto the motion tokens. |

### Phase 2b — relationship links (2026-09-20)

24 link sites wired across 14 features, all through `app-entity-link` or
`DataTableColumn.reference`. Details per site in [relationship-links.md](relationship-links.md).

**Three further dead links found while doing it**, all the same class — a destination whose
declared permission was weaker than the guard on its own route, so a role holding only the
declared key was shown a link the router then refused:

| Destination | Declared | Route actually guarded by |
|---|---|---|
| `commission-rule` | `commission.show` | `commission.manage` |
| `loyalty-tier` | `loyalty.tiers.show` | `loyalty.tiers.manage` |
| `settlement-setting` | `settlement-settings.show` | `settlement-settings.update` |

The first was found by reading; the other two were found by the new regression guard
`shared/utils/entity-destinations.spec.ts`, which walks the real (partly lazy) route tree and
asserts, for every destination, that the path has an `:id` child and that the declared
permission is the one that route is guarded by. Neither property is enforced by the type
system — `satisfies` only proves the key exists somewhere in the generated union.

Not linked, deliberately:

- **CMS pages, content blocks, navigation menus, FAQs, FAQ categories** — `createCrudRoutes`
  only emits a `:id` route when a feature supplies a `detail` loader, and none of these five
  do. Their only `:id` route is `:id/edit`, a form gated on `update`; an edit form is not a
  detail destination. Blocked on T3-12, which builds the detail screens (the backend already
  serves `GET /{id}` for all five).
- **Invoice lines** — the migration denormalizes `sku`, prices and name onto the row and
  declares `product_id` `nullOnDelete`; its own comment says "denormalized at issue time". A
  line must read as issued, so the same snapshot rule as order lines applies, and the
  explanation from `order-views.ts` was copied into `invoiceItemColumns`.
- **Every vendor cell in settlements and commissions** — the resources emit a `vendors.id`
  while `/tenant-vendors/:id` takes a `tenant_vendors.id`. Backend gap BG-1.
- **Wallet account header** — the customer name is the page *title* there, and
  `app-detail-header` has `subtitleReference` but no `titleReference`. The info-card
  occurrence is linked; adding a title input is a shared-component change, deferred.

### Tier 3 — first batch (2026-09-20)

| Item | State |
|---|---|
| **T3-1 hand-rolled tables** | **Closed.** All seven migrated to `app-data-table` — dashboard ×2, report view, reference data ×2, user-group members, inventory adjustment lines — plus the webhook attempt-history card stack. `grep -rl "<table" src/app/features` now returns **nothing**, which is the same state admin reached with A6. Reference data dropped its detached `app-paginator` for the table's own `[data]` pager; adjustment lines carry the sign through `rowClass` so it reaches the stacked mobile card too. |
| **T3-7 competing reds/greens** | **Closed.** No `--dangerColor` or `--successColor` remains in any feature SCSS; status and destructive roles are on `--appNegativeColor` / `--appPositiveColor` (admin A2). |
| **T3-6 raw ISO dates** | **Closed** for webhooks, webhook deliveries, notifications, settlement and payout detail — all now go through the repo's `formatBackendUtcDateTime` / `localDateTime`, with `bdi dir="ltr"` on opaque identifiers. |
| **T3-9 missing mobile breakpoints** | **Closed.** `notifications`, `webhooks` and `support-tickets` gained the 767px block; the `minmax(320px, 1fr)` grids in settlements, commissions and tax detail collapse to one column. |
| **T3-10 long-content truncation** | **Closed** across six list stylesheets (cms, faqs, seo, notifications, support-tickets, webhooks), relaxing on the stacked mobile card. |
| **T3-13 read-only permission matrix** | **Closed.** Tenant role detail now lists *granted* keys as grouped, counted chips instead of a disabled checkbox per catalogue key. A key the catalogue does not describe — `currencies.show` is enforced but uncatalogued — falls into a trailing "unknown" group rather than disappearing. |
| **T3-2 row-action menus** | **Closed.** All 16 lists converted — cms ×3, faqs ×2, seo redirects, commissions ×2 (adjustments has no actions column), settlements ×3, wallet ×2, loyalty ×3 — plus user-groups and price-lists picked up on the way. 38 lists used the row menu before this pass; **53** do now. Every handler, `data-testid`, `[disabled]` rule, `*appHasPermission` gate and confirm dialog was carried across unchanged. |
| **T3-8 list density** | **Closed.** `[compact]` on 69 lists and `[pageSizeOptions]` (15/25/50) on 28. Every binding was checked against `ListPageController.applyPage` first, so no page-size control was wired that the server would ignore. |

Two deliberate exceptions inside T3-2, both recorded because they look like misses:

- `faq-list` keeps its reorder move-up/move-down arrows inline. They are icon buttons that only
  exist while a reorder draft is open, and a two-click nudge behind an overflow menu would make
  reordering unusable. Its three normal-mode text actions did move.
- `faq-list` binds `[pageSizeOptions]` on its separate `app-paginator` rather than on the table,
  because it feeds the table `[rows]` so a draft reorder can be rendered.

Two agents in this batch were interrupted mid-file by a session limit. The half-written files
(`user-group-detail`, `cms-page-list`) were completed by hand rather than reverted, and the
whole tree was re-verified green before committing; nothing partial was left in.

One practical note for anyone running several agents over this repo at once: the Vitest suite is
flaky *under parallel-agent load* on this machine — runs showed 2–16 files failing with
`Test timed out in 5000ms`, in different features each time, all passing in isolation and in a
final quiet run. Treat a mid-flight red run as noise; only a run taken when the tree is settled
means anything.

Completing T3-2 surfaced a latent trap worth recording: the repo-wide nested-anchor guard in
`data-table.component.spec.ts` is **feature-scoped**, not file-scoped. Adding a `reference` to a
column keyed `name` in one file makes the guard flag *any* `appDataTableCell="name"` template in
the same feature folder that emits its own `<a>`. Both hits were genuine — the user-group and
price-list lists were hand-rolling a `routerLink` where the shared mechanism now exists — so the
fix was to move them onto `reference` columns, not to loosen the guard.

### Phase 2b re-check (2026-09-20, after the first push)

A second pass over every page, re-walking the link inventory rather than trusting the first one.
It found a **third** variant of the dead-link class — this time not in the destination registry
but in hand-rolled cell anchors:

Five resources (the CMS trio, both FAQ lists) have **no detail route at all**; `createCrudRoutes`
only emits `:id` when a feature supplies a `detail` loader. Their headline cell therefore linked
straight to `:id/edit`, which is guarded by `update`, from a list that only needs `show`. A
read-only CMS or FAQ role was handed a link the route guard then refuses. Same for the loyalty
tier code cell (`tiers.show` list → `tiers.manage` editor) and the Edit item in the
settlement-setting row menu (`show` list → `update` editor).

All eight now resolve to readable text for a role that cannot open the editor, via `canEdit()`
with a plain-text `@else`, or `*appHasPermission` on the menu item. The commission-rule menu item
was gated too — `commission.manage` already gates that whole tree, so it was never reachable-but-
refused, but gating it keeps one rule instead of an exception.

Pinned by a new guard in `data-table.component.spec.ts`: an `<a [routerLink]="editLink(…)">`
inside a cell template must sit behind `canEdit()` or `*appHasPermission`. It found three of the
eight on its first run.

So this pass fixed **six** dead links in the registry and **eight** in templates, in three
distinct shapes — a wrong id, a permission weaker than the route's, and a link to an editor from
a read-only list. Two automated guards now cover all three.

### Known shared-layer hazard (not introduced here, not yet fixed)

`DataTableComponent.rowCommands` makes a whole row clickable when *any* column's
`reference(row).id` equals `row.id`. A row whose own id coincidentally equals a foreign key it
references will therefore navigate to that foreign record. Pre-existing and repo-wide (payments,
recommendations and coupons have the same exposure); flagged by two independent reviewers during
this pass. The fix is to mark the self-reference column explicitly rather than inferring it by
value equality.

### Late audit batch (2026-09-20)

A Phase 1 auditor reported long after its siblings; most of its findings were already fixed, but
five survived verification and are now closed:

| Item | What landed |
|---|---|
| **`dateRange` on both logs** | `AuditLogFilter::dateRange` and `SearchQueryLogFilter::dateRange` are implemented server-side and forwarded by both controllers, but each frontend model omitted them behind a comment claiming "there is no shared date-pair control". **That comment was stale** — `twoElementRangeQueryValue` and `rangeQueryParams` both exist here, and three features already use them. Both logs now expose the admin's `kind: 'text'` control, and tests assert the request actually carries `dateRange[0]`/`dateRange[1]` rather than a bare param. |
| **Report view** | The weakest screen in the app. The raw `mat-card` shell became `app-entity-card` with the type/period/date controls moved out of the body into the header actions; the hand-rolled `<dl>` metric grid became `app-stat-card` with tone and icon; and an unknown `:type` in the URL now renders `app-not-found-state` instead of being silently coerced to `revenue` while the address bar claimed otherwise. |
| **Dashboard tile exits** | The `tileActions` slot existed but was unused across the whole file, so the three extract tiles had no "View all" route to the real list. Each is gated on its **destination's** key, not `dashboard.show`. |
| **Physical shorthand** | The last one in feature SCSS (`.dashboard-jump__chip`) became `padding-inline`, deleting the `:host-context(body.rtl-enabled)` override it needed. |
| **Duplicated list SCSS** | `audit-logs` and `search-query-log` each re-declared `__toolbar`/`__filters`/`__body`, which `_list-toolbar.scss` already supplies globally (admin's A5). Deleted after checking each rule was genuinely redundant — `__filters` was inert anyway, `app-filter-bar` being `display: contents`. |

**A permission gate that failed open.** Wiring those up surfaced `NG8116`: a structural directive
used in a template but missing from the component's `imports` array **does nothing** — Angular
renders the element unconditionally. `commission-rule-list` had one, so its gate was silently
inert. The compiler only warns, buried in a build log, and `ng test` still passes.

A new guard in `has-permission.directive.spec.ts` turns that into a failure, stripping HTML
comments first so the several templates that document *why* they carry no gate are not misread as
usages. The gate itself turned out to be redundant machinery I had added — `/commission-rules` is
guarded by `commission.manage` and the controller puts that key on every action including reads,
so the list is unreachable without it. It was removed and the editor-link guard given a documented
one-entry exemption instead, rather than keeping a dead gate to satisfy a check.

### The stale-comment sweep (2026-09-20)

The `dateRange` find turned out to be a **pattern, not a one-off**. Seven other features carried
the same premise — "no Tagus form primitive in this app renders a date pair yet", "stays
unexposed until a shared date-pair control exists", "the call made throughout". Every one was
checked against its **tenant** controller, and every one was wrong:

| Feature | Tenant controller whitelist | Lists |
|---|---|---|
| brands | `BrandController:88` | 1 |
| categories | `CategoryController:73` | 1 |
| cms | `CmsPageController:84`, `ContentBlockController:75`, `NavigationMenuController:75` | 3 |
| faqs | `FaqController:90`, `FaqCategoryController:81` | 2 |
| inventory | `InventoryAdjustmentController:37`, `InventoryMovementController:29` | 2 |
| products | `ProductController:76` | 1 |
| support-tickets | `SupportTicketController:85` | 1 |
| **customers** | `UserController:103` — `createdBetween`, same `whereBetween` shape under a different key | 1 |

**12 list screens had date filtering the backend already supported and the UI simply never
offered.** All now expose it, and every one is covered by a test asserting the request carries
the indexed pair `…[0]`/`…[1]` — Laravel's `whereBetween` bails unless `count($dates) === 2`, so
a bare scalar would have been silently discarded and the filter would have looked broken rather
than absent.

Corrections made while doing it, each of which the code previously asserted wrongly:

- `inventory-filters.model.ts` claimed `dateRange` was whitelisted on "adjustments, movements,
  locations and balances". Only the first two are; a test now pins that locations and balances
  never send it.
- Products' **export** genuinely cannot take it — `ProductController::exportFilters()` whitelists
  a narrower set — so the export params are deliberately unchanged, and the reason is recorded in
  the code. Customers' export *can*, because `UserController::exportFilters()` forwards
  `$request->all()`.
- `user-filters.model.ts` also lists `createdBy`/`updatedBy` as reachable. Those take an **admin
  id**, so offering them means a tenant-admin picker rather than a text control — left unexposed,
  now with the real reason recorded instead of the false one.

All new Arabic strings in this batch were written by the implementing agents, not a translator,
and should get a native review: `أُنشئ بين`, `مُسجَّل بين`, `قُدِّم بين`, `انضم بين`.

Still open, same class: `shipping-providers` carries a comment about filters "not exposed on this
guard at all" — that one reads as a genuine backend absence rather than a stale premise, but it
has not been verified.

### Backlog batch 3 (2026-09-20) — and the first backend change

| Item | State |
|---|---|
| **T3-12 CMS/FAQ detail screens** | **Closed.** All five built — CMS pages, content blocks, navigation menus, FAQs, FAQ categories — each `app-detail-page` + `app-detail-header` + `app-detail-tabs` with one tab per locale the payload actually carries. `app-content-viewer` went from **zero consumers to four**; specs assert its frame's `sandbox` attribute is present and empty and that the markup never becomes live DOM. Every endpoint was verified against `routes/tenant-api.php` and the Tenant resource before use. |
| **Five destinations registered** | `cms-page`, `content-block`, `navigation-menu`, `faq`, `faq-category` now resolve, so those five headline cells link to the **record** instead of the `canEdit()`-gated editor. The route/permission guard passes 75 assertions. |
| **T3-3 field-level 422** | **Closed** across eight forms. Three had no mapping at all (`storefront-home`, `store-settings`, the tenant-vendor commission editor); the rest mapped but rendered nothing. `storefront-home` needed a parser for Laravel's indexed `home_config.sections.N.field` keys so an error lands on the right section. |
| **T3-14 `[refreshing]`** | **Closed** on all 15 detail pages. |
| **T3-5 `app-translatable-input`** | 3 of 4. See the deliberate exception below. |
| **BG-1 (backend)** | **Half closed.** `vendor_name` now ships on the five tenant resources; six cells stop reading `#37`. The link half is still open — see below. |

**The `[refreshing]` work turned out to be a bug fix, not polish.** Several pages called
`reload()` after a write, and `reload()` set `status('loading')` unconditionally — so
`markAsRead`, the webhook `retry`, the support-ticket save, every wallet and loyalty lifecycle
move, and every tenant-vendor status change **blanked the record the operator was working on**
and lost their scroll position. Each page now distinguishes a first load from a refetch, and
`finalize` clears the flag on success, 404, error and teardown alike.

Two latent bugs were found and fixed in passing, both the same shape: `seo-redirect-list.submit()`
and `storefront-settings.submit()` each bailed out of a guard clause *after* flipping the busy
flag and never released it, leaving the save button permanently disabled and the form looking
dead.

**Deliberate exceptions, recorded because they look like misses:**

- `content-block-form` was **not** converted to `app-translatable-input`. A block translates
  exactly one field, `content`, and it is rich text; `app-translatable-input` renders inputs and
  textareas only, so converting it would have replaced `app-rich-text-input` with a plain
  textarea — a functional regression. Same reason `faq-form` keeps its two answer editors outside
  the control while its `question` moved in.
- `app-settings-form` still has **zero consumers**, and store-settings deliberately did not adopt
  it: it groups by a `section` key the tenant response has no equivalent for, exposes only a
  whole-form `readOnly` where this response carries a per-row `writable` flag, and serialises
  booleans as `1|0` where this endpoint takes real booleans. The narrower fix was taken and the
  chrome added directly.
- No related-list tabs on the three CMS detail screens: nothing in any module's filter accepts a
  `cmsPageId`/`contentBlockId`/`navigationMenuId`, so a tab would rest on a query parameter that
  does not exist. The **FAQs-in-this-category** tab *is* backed (`FaqFilter::faqCategoryId`,
  whitelisted by `Tenant\FaqController::indexFilters()`) and has since been registered — it is
  the only verified parent filter among the five, and `related-detail-tabs.spec.ts` now pins both
  that it exists and that the other three resolve to no tabs at all.

**A correction to this guide's own BG-1 entry.** It proposed eager-loading `vendor:id,name`.
That would have thrown: `Vendor` is an Astrotomic `TranslatableContract` and `name` lives in
`vendor_translations`, not on `vendors`. The load is `vendor.translations`, which is also what
keeps `Modules/Vendor/Tests/Feature/VendorNamePerformanceTest.php` green.

## Remaining work

Not started in this pass. Listed in the order the audit ranks them.

| # | Item | Scope |
|---|---|---|
| T3-11 | Write surfaces injected **below** the list/detail table instead of a route or dialog — 8 reason forms with no focus trap, no Escape and no focus restore, appearing below a 15-row table. | 8 flows |
| T3-4 | `app-money-input` still has **zero consumers** — 8 raw money fields with no `moneyFormat`/`moneyZero` validation. (`app-content-viewer` is now consumed; `app-settings-form` is deliberately unused, see above.) | 8 fields |
| — | `vendor_name` and `tenant_vendor_id` are absent from the **mutation** responses (settlement generate/dispute/resolve, payout transitions, settings PUT, adjustment create) because those paths do not re-read; those screens fall back to `#id` until they refetch. | 8 endpoints |
| — | `payout-detail`'s vendor row moved down one position: `InfoCardRow` carries text only, so a linking row must be projected, and projected rows render after data rows. Fixing the order properly means giving `InfoCardRow` an optional reference. | 1 row |

### Backend gaps still open

BG-2…BG-9 are unchanged and still additive; none touches an enum or ACL key, so `gen:types`
output is unaffected by any of them.

**BG-1 is closed.** Both halves.

The vendor *name* came first (`vendor.translations` — `Vendor` is Astrotomic-translatable, so
there is no `name` column to select). The vendor *link* needed a decision, because
`/tenant-vendors/{id}` takes a `tenant_vendors.id` while these rows carry a `vendors.id`, and
`tenant_vendors` is a join keyed `(tenant_id, vendor_id)`.

The option taken — chosen by the user over denormalising a column, which would have been a
migration — is a **tenant-scoped correlated subquery in the read paths**:

```php
->select('settlements.*')
->addSelect(['tenant_vendor_id' => TenantVendor::select('id')
    ->whereColumn('tenant_vendors.vendor_id', 'settlements.vendor_id')
    ->where('tenant_vendors.tenant_id', $tenantId)
    ->limit(1)])
```

Deliberately **not** a relation: `hasOne(TenantVendor::class, 'vendor_id', 'vendor_id')` resolves
an arbitrary tenant's row when lazy-loaded. The subquery cannot cross tenants because it reuses
the same `$tenantId` the surrounding query is already filtered by, and the unique index
guarantees at most one match.

Two traps worth carrying forward:

- The explicit `select('<table>.*')` is **required**, not stylistic. `addSelect` on a query whose
  `columns` are still null makes the subquery the *only* selected column and silently drops every
  real field. A test pins that the real columns survive.
- Settlements, payouts and settings take it in their repositories, but the two **commission** read
  paths query the model directly in the controller and never touch their repository, so it lives
  there instead.

The test that justifies the whole design: a second tenant with its own association row for the
*same* vendor, asserting each payload returns this tenant's id. Backend suites: 108 tests, 332
assertions.

Still absent on the **mutation** responses (settlement generate/dispute/resolve, payout
transitions, settings PUT, adjustment create) because those paths do not re-read — the UI falls
back to `#id` until the screen refetches.

## Verification record

Executed, at the end of the Phase 2b sweep:

- `bunx tsc -p tsconfig.app.json --noEmit` — clean.
- `bunx sass --load-path=node_modules src/styles.scss` — compiles after the token, motion,
  Arabic-typography and print changes.
- `bunx ng test --watch=false` — **182 spec files, 1248 tests passing**, no unhandled errors.
  Baseline at the start of this pass was 171 files / 1139 tests.
- New specs: `entity-destinations.spec.ts` (the route/permission guard above),
  `status-chip.component.spec.ts` (the lifecycle tones), plus per-feature link specs added by
  each feature pass. Extended: `entity-link.component.spec.ts` (string route keys),
  `data-table.component.spec.ts` (row click yields to links and to a text selection).

**Not performed — no running application in this session:** light/dark, LTR/RTL, mobile/desktop
and keyboard walkthroughs, `prefers-reduced-motion` emulation, and any visual confirmation of
the Arabic font, the new chip tones, the row-hover treatment or the print layout. SCSS
compilation and DOM unit tests cannot establish rendered contrast, clipping or animation
appearance. In particular the print stylesheet and the Arabic typography have **only** been
reviewed statically and should be confirmed with `ng serve` before they are relied on.
