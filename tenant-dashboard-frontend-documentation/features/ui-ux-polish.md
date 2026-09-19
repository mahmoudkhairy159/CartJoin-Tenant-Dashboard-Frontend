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

_Filled in as each backlog tier lands._

## Verification record

_Filled in as each backlog tier lands._
