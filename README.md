<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Tenant Dashboard

**Store operators manage products, orders, promotions and staff access within their own tenant.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-tenant--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/CartJoin-Backend)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-tenant.cartjoin.com-2EA043?style=flat-square)](https://tenant.cartjoin.com)
[![CI](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend/actions/workflows/ci.yml)

[Storefront](https://cartjoin.com) · [Merchant platform](https://platform.cartjoin.com/) · [Laravel API](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Product guides](https://github.com/mahmoudkhairy159/CartJoin-Client-Docs)

</div>

A catalog editor can switch between English and Arabic while working. The [Playwright tests](e2e/localized-product-media.spec.ts) check image column order in right-to-left mode, search state and keyboard focus after the language changes.

![Store operator dashboard showing orders, sales and items that need attention](https://raw.githubusercontent.com/mahmoudkhairy159/CartJoin-Platform-Frontend/fa359d47885c6f9ac085aa5cff8fad8e390212f2/public/guided-screens/tenant-dashboard-960w.webp)


## Try it live — demo accounts

Every surface is deployed and bilingual (English / Arabic). Log in with these demo accounts:

| Surface | Link | Login (identity) | Password |
| --- | --- | --- | --- |
| Storefront — shop as a customer | [cartjoin.com](https://cartjoin.com) | `demo.user@cartjoin.test` | `Cartjoin@12345` |
| Admin dashboard | [admin.cartjoin.com](https://admin.cartjoin.com) | `demo.admin@cartjoin.test` | `Cartjoin@12345` |
| Tenant dashboard | [tenant.cartjoin.com](https://tenant.cartjoin.com) | `demo.tenant@cartjoin.test` | `Cartjoin@12345` |
| Vendor dashboard | [vendor.cartjoin.com](https://vendor.cartjoin.com) | `demo.vendor@cartjoin.test` | `Cartjoin@12345` |
| API | [app.cartjoin.com](https://app.cartjoin.com) | — | — |
| Merchant onboarding | [platform.cartjoin.com/en](https://platform.cartjoin.com/en) | — | — |
| Client guides | [docs.cartjoin.com/docs/en](https://docs.cartjoin.com/docs/en) | — | — |

The storefront login accepts the demo email or any registered mobile. Data resets with each deployment — create your own test orders freely.


## Coverage

| Area | Screens |
|---|---|
| **Catalog** | Products & variants, categories & tree, brands, price lists, taxes |
| **Orders** | Orders, invoices, refunds, returns, shipments |
| **Growth** | Coupons, gift cards, flash sales, banners, CMS content & navigation, FAQs |
| **Inventory** | Multi-location balances and stock movements |
| **Team** | Tenant admins, custom roles & permission editor, users & groups |
| **Config** | Tenant settings, payment gateways, shipping zones, webhooks |

On **Products** and **Orders**, **Saved views** remembers the current search and filters
under a name. Products views also remember the sort order. Select a view to apply it
from page 1. Views live in the current browser for your account and store, and changes
appear in other open tabs for the same page.

Banner edits from **Banners** save as drafts. A staff member with
`storefront.settings.manage` can preview them alongside the home introduction and publish them in **Storefront → Design**. **Home layout** saves the layout configuration. The current storefront uses its built-in section order and the visibility controls in **Design**.
Staff with `reports.show` can open **Banner performance** from **Banners** or
**Insights** to see measured impressions, clicks, and CTR by banner and placement.

### Customer records and inventory

Platform staff manage bulk customer identity imports. The store dashboard exports local customer relationships and keeps the team workbook in Reference data. Old customer import permissions cannot enable an upload here.

Stock changes use one line per variant. The API returns indexed validation errors and applies the full adjustment atomically. Location edits send English and optional Arabic names. Leaving the Arabic key out preserves it. Sending an explicit null clears it.

### Order refunds

Open the order to preview a refund. Enter a positive quantity for at least one item and a positive amount with up to two decimal places. The form rejects zero even with leading zeros. Check the preview before confirming. If the request times out, retry without editing the form to reuse its idempotency key. Track the result in **Refunds**.

## Engineering notes

- **Scoped by construction** — a lint-enforced test (`no-tenant-scope.spec`) fails the suite if any file reintroduces a `tenant_id` payload, `?tenantId=` filter or `X-Tenant-ID` header outside the five pre-token auth calls
- **Permission editor** — the assignable catalogue comes from `GET /permissions`; custom roles hydrate their permission lists lazily
- **Same design language** — shared components are ported from the admin dashboard; no second design system
- **Restored filters** — the [filter bar](src/app/shared/components/filter-bar/filter-bar.component.ts) resolves entity names through `@cartjoin/dashboard-core/entity-filter-labels`. A brand or category chip shows its selected ID until the name is available. Changing the dashboard language refreshes the name even when the ID stays the same. The [component tests](src/app/shared/components/filter-bar/filter-bar.component.spec.ts) cover saved views and English to Arabic switching.

### Search and address fields

The [entity picker](src/app/shared/components/entity-select/entity-select.component.ts) clears the previous selection and its options as soon as you type, then waits 300 ms before sending the next search. Its busy state covers both the option list and the saved label. The [picker tests](src/app/shared/components/entity-select/entity-select.component.spec.ts) cover late responses and changes to the parent selection. While the list is open or loading, Enter selects the highlighted option if one is available. It cannot submit the surrounding form.

The [variant picker](src/app/shared/components/variant-picker/variant-picker.component.ts) cancels pending variant requests when you change or clear the product. Inventory adjustments, price lists, vendor agreements and flash sales only offer variants of the current product.
On a new price list row, choose **Edit** beside the product name to reopen search. The existing selection stays in place until you type or pick a replacement.

Branch addresses, staff addresses and the shipping origin in Store settings use the same [location sources](src/app/features/geo/services/geo-lookup.service.ts). They look up a saved region by ID, keep the parent filter when paging and wait for a parent before loading child options. Changing the country clears both the state and city. The [address tests](src/app/features/geo/components/geo-cascade/geo-cascade.component.spec.ts) verify the dependent controls and requests.

The [password field](src/app/shared/components/password-field/password-field.component.ts) registers once with its parent form. Its internal input uses a standalone model. The [reactive form test](src/app/shared/components/password-field/password-field.component.spec.ts) checks that editing and leaving one field updates only the corresponding control.

### Sidebar and mobile navigation

At 320px, search and the language switcher should each have a separate touch target. Check both English and Arabic when changing the header. Focusing search expands the field across the toolbar.

On desktop, use the header button to collapse the sidebar. Hover over the rail or focus a link to read its labels. The current link stays highlighted when you filter a list or open a record. Below 1200px, the same button opens a drawer. Switching layouts keeps the desktop rail preference and starts the drawer closed.

Escape, **Close** and a tap outside the drawer return focus to the header button. Opening a different page moves focus to its main content. The dashboard behind the drawer stays still while you scroll the navigation.

The [Tagus sidebar](src/app/layout/sidebar/sidebar.component.ts) and header use the same [layout state](src/app/layout/sidebar/sidebar-collapse.service.ts). Bind `[attr.inert]="collapse.drawerOpen() ? '' : null"` to background controls outside the main column. The [sidebar styles](src/styles/_sidebar.scss) mirror the entrance in Arabic and skip it with reduced motion. The [sidebar tests](src/app/layout/sidebar/sidebar.spec.ts) cover navigation, dismissal and switching between layouts.

## Run locally

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend) first. Use Node.js 24.15+ (24.x) and the Bun version in `package.json`.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/tenant/v1`. Match `tenantCode` to the local store you seeded.

```bash
bun install --frozen-lockfile
bun run start
```

Open `http://localhost:4200/auth/login` and sign in with a local store operator account you created in the development database.

### Dedicated and shared sign-in

The [CI build](.github/workflows/ci.yml) runs `bun run build` with the dedicated [production environment](src/environments/environment.ts). It sends the configured store code for sign-in and password recovery, even if a link contains a different `workspace`. Both checked-in environments use `TEN001`.

For one dashboard serving multiple stores, build with `tenantCode: null` in the Angular environment used for that deployment and point Laravel’s `SUBSCRIPTION_DASHBOARD_URL` at its HTTPS origin. [Angular’s build configuration](angular.json) has no named shared profile. A deployment can supply its own environment file through `fileReplacements`. On a shared build, `/auth/login?workspace=new-shop&lang=ar` prefills the workspace and opens in Arabic. A saved dashboard language takes precedence over `lang=en` or `lang=ar` in either build.

### Checks

Run these checks in a separate terminal.

```sh
bun run test --watch=false
bun run lint
bun run knip
bun run format:check knip.json package.json
bun run audit:duplicates
```

Knip follows Angular's entry point, TypeScript and Sass. A same-file reference counts as a use. The named style entries cover the partials loaded through Sass `meta.load-css` in `src/styles.scss`. Angular compilation checks HTML bindings.

Pass the files you want checked to `bun run format:check`. The optional duplicate scan prints matches of at least 60 tokens under `src/app`, excluding specs, generated enums and permission keys.

## Scripts

| Command | What it does |
|---|---|
| `bunx ng serve` | Dev server |
| `bunx ng build` | Production build |
| `bunx ng test` | Vitest suite |
| `bun run gen:types` | Regenerate enums and permission keys from the backend |
| `bun run gen:types:check` | Check enums and tenant permission keys against Laravel |
| `bun run gen:icons` | Rebuild the Remix Icon subset from the app and dashboard-core |
| `bun run gen:icons:check` | Check the committed icon subset against those sources |
| `bun run i18n:merge` | Merge per-feature i18n fragments into the two catalogues |

The type generator looks for `../CartJoin-Backend` by default. Use `--backend <path>` or `BACKEND_REPO_PATH` to select a different checkout. [CI](.github/workflows/ci.yml) pins a backend revision and runs both read-only generator checks.

## Structure

```
src/
  app/
    core/      api client, auth, authorization, guards, interceptors, i18n, theme, uploads
    domain/    models/ (hand-written)  enums/ (generated)
    layout/    shell: sidebar, header, nav search, notification bell, page header
    shared/    reusable components, form helpers, list utilities, pipes, validators
    features/  one folder per feature area
  styles/      design tokens and shared SCSS partials
  testing/     shared spec fixtures and stubs
public/i18n/   en.json, ar.json
scripts/       code generation and i18n tooling
```

## Generated files

Run `bun run gen:types` after changes to Laravel enums or `config/tenant_acl.php`. Review and commit the generated files under `src/app/domain/enums/` and `src/app/core/authorization/permission-keys.ts`. Each file keeps the backend revision that last changed its contents.

After changing icon references or updating dashboard-core, run `bun run gen:icons` with `uv` installed. Commit both `src/styles/_remixicon-subset.scss` and `src/styles/remixicon-subset.woff2`. The generator includes icons used by RTL styles. CI checks the source and output hashes without running Python.

## Dashboard loading

Startup loads the selected translation file. If Arabic is unavailable at startup, the app tries English and keeps the saved preference for the next visit. Keep the English and Arabic keys in sync. The browser selects WOFF2 fonts by Unicode range. Charts reserve their layout space and load the renderer when they enter the viewport. Test a cold login and a chart page in each language after changing these paths.

## Conventions

See [CLAUDE.md](CLAUDE.md) for the working agreement and [CartJoin documentation](https://github.com/mahmoudkhairy159/CartJoin-Client-Docs) for the operator guides.

Signed-in requests use the tenant in the JWT. Before sign-in, the [workspace interceptor](src/app/core/interceptors/tenant-identity.interceptor.ts) sends the configured or requested workspace as `X-Tenant-Code`. Invitation acceptance uses the workspace in the invitation.

## The platform

CartJoin also includes a [merchant platform](https://github.com/mahmoudkhairy159/CartJoin-Platform-Frontend) and these companion repositories.

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>

## Report generation and exports

Order operations and shopping funnel share the
[report detail styles](src/app/features/reports/report-detail.scss) for filters,
actions and tables. The customer cohorts report keeps its wider table layout.

Customer cohorts, merchant lifecycle, order operations and shopping funnel use the
[report job tracker](src/app/features/reports/report-job-tracker.ts). Generation
and export run independently. Each tracker checks immediately and then every
three seconds for up to 40 ticks. It skips ticks while a request is pending and
times out each request after 15 seconds. A slow job can still be running after
the last check. Generation is unavailable until the snapshot request finishes.
If a status check times out or fails, **Recheck export** uses the existing job ID.

Changing the applied period or leaving a report cancels outstanding checks.
The [cohort tests](src/app/features/reports/cohorts/cohort-report.component.spec.ts)
cover cancellation, export retries and generation refresh.
