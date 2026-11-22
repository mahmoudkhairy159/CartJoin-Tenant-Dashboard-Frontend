<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Tenant Dashboard

**The store operator's back office — run one storefront inside the marketplace.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-tenant--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/CartJoin-Backend)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-tenant--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://tenant-cart-join.mahmoud-khairy.com)

*Frontend #3 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/CartJoin-Backend) platform.*

</div>

---

## What this is

Everything a store operator needs to run their tenant: catalog, orders, shipments, promotions, staff roles. Tenancy is implicit — the operator's JWT carries the tenant claim, so there is no tenant picker and no tenant field anywhere in a payload. You can only ever see your own store.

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

## Engineering notes

- **Scoped by construction** — a lint-enforced test (`no-tenant-scope.spec`) fails the suite if any file reintroduces a `tenant_id` payload, `?tenantId=` filter or `X-Tenant-ID` header outside the five pre-token auth calls
- **Permission editor** — the assignable catalogue comes from `GET /permissions`; custom roles hydrate their permission lists lazily
- **Same design language** — shared components are ported from the admin dashboard; no second design system

## Run locally and try the demo

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend#running-locally) first. Use Node.js 24.15+ (24.x) and npm with the checked-in npm lockfile. Bun 1.3+ is used for the code generation commands below.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/tenant/v1`. Set `tenantId` to `1` for a freshly seeded database.

```bash
npm ci --legacy-peer-deps
npm start
```

Open `http://localhost:4200/auth/login` and sign in.

| Email | Password |
| --- | --- |
| `demo.tenant@cartjoin.test` | `Cartjoin@12345` |

Open Catalog or Orders for Northstar Marketplace.

## Scripts

| Command | What it does |
|---|---|
| `bunx ng serve` | Dev server |
| `bunx ng build` | Production build |
| `bunx ng test` | Vitest suite |
| `bun run gen:types` | Regenerate enums and permission keys from the backend |
| `bun run gen:types:check` | Fail if the generated files have drifted (CI gate) |
| `bun run i18n:merge` | Merge per-feature i18n fragments into the two catalogues |

Point the generator at a backend elsewhere with `--backend <path>` or `BACKEND_REPO_PATH`.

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

`src/app/domain/enums/**` and `src/app/core/authorization/permission-keys.ts` are generated from the
backend and committed. Never edit them by hand; re-run `bun run gen:types` after a backend change.

## Conventions

See [CLAUDE.md](CLAUDE.md) for the full working agreement, and
[`tenant-dashboard-frontend-documentation/`](tenant-dashboard-frontend-documentation/) for the
implementation plan, per-feature guides, and open backend questions.

The one rule worth repeating here: **this surface never sends a tenant scope.** No `tenant_id` in a
payload, no `?tenantId=` filter, no `X-Tenant-ID` header. The acting tenant is a claim inside the
JWT. A spec enforces it across the source tree.

The single exception is sign-in and password recovery, which run before a token exists. The backend
resolves the store from the request's subdomain, or from an `X-Tenant-ID` header when there is no
subdomain to read. Deploy at `<code>.example.com` and nothing extra is needed; deploy at a shared
hostname and set `tenantId` in the environment file, or sign-in cannot resolve a store at all.

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/CartJoin-Backend):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
