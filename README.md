<div align="center">

# CartJoin — Tenant Dashboard

**The store operator's back office — run one storefront inside the marketplace.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-tenant--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB)
[● Live](https://img.shields.io/badge/%E2%97%8F%20live-tenant--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://tenant-cart-join.mahmoud-khairy.com)

*Frontend #3 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) platform.*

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

## Engineering notes

- **Scoped by construction** — a lint-enforced test (`no-tenant-scope.spec`) fails the suite if any file reintroduces a `tenant_id` payload, `?tenantId=` filter or `X-Tenant-ID` header outside the five pre-token auth calls
- **Permission editor** — the assignable catalogue comes from `GET /permissions`; custom roles hydrate their permission lists lazily
- **Same design language** — shared components are ported from the admin dashboard; no second design system

## Try it — demo account

Log in as the store operator at the [live dashboard](https://tenant-cart-join.mahmoud-khairy.com) or against a locally seeded backend.

| App | Demo email | Password |
|---|---|---|
| Tenant dashboard | `demo.tenant@cartjoin.test` | `Cartjoin@12345` |

The same account works on both — a fresh `migrate --seed` backend creates identical accounts (see the [core README](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB#try-it--seeded-demo-accounts) for the other guards: admin, vendor, customer).

## Running locally

```bash
npm install --legacy-peer-deps
npx ng serve
```

Login resolves the tenant from an `X-Tenant-ID` header or the request subdomain (pre-token only); the deployed build pins `tenantId` in the environment for the fixed dashboard hostname.

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) · [Storefront](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend) · [Vendor portal](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Vendor-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
