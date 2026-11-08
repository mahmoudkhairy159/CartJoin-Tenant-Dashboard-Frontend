# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The **Tenant Admin dashboard** for a multitenant e-commerce marketplace — the back office a single
store operator signs into. It is the client for **one** backend guard: `tenant-api`
(`/api/tenant/v1/**`). The platform admin dashboard, vendor portal, and customer storefront are
separate applications and are out of scope.

It is built as a near-clone of the platform admin dashboard: same Angular 22 stack, same Tagus-ported
design system, same shared components, same conventions. Only the API surface, the permission
catalogue, the navigation, and the feature set differ.

## External sources of truth

Both live as **sibling directories** of this repository. Read them directly with the file tools.

| Source | Location | Use for |
|---|---|---|
| **Backend** | `../Laravel-Multitenancy-Ecommerce-Single-DB` | **The only API contract** |
| **Route files** | `../Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/routes/tenant-api.php` | **Ground truth — beats every doc** |
| Controllers / Resources | `Modules/<Name>/App/**/{Controllers,Resources,resources}/Tenant/**` | Exact response shape and field names |
| Requests (validation) | `Modules/<Name>/App/Http/Requests/Tenant/**` | Payload keys, required fields, 422 field names |
| ACL keys | `Modules/<Name>/config/tenant_acl.php` | Codegen input |
| Enums | `Modules/*/App/Enums/*.php` | Codegen input — never transcribe by hand |
| Tenant Postman collection | `documentation/postman/Tenant APIs.postman_collection.json` | Feature grouping only |
| API reference | `documentation/api-reference.md` lines 1468–3096 | Per-endpoint filters and body keys |
| **Admin dashboard** | `../Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend` | **The design system and every code pattern** |

**Before implementing any backend-facing behavior** — a service, a payload, a filter, an error case —
open the module's `routes/tenant-api.php` and its controller, resource, and form request. Do this
first, every time. Never invent backend behavior: if an endpoint, field, status code, enum value, or
permission key is not in the backend checkout, it does not exist.

**Before implementing any UI** — open the matching screen or shared component in the admin dashboard
and port it. That application already contains the Tagus port; this one reuses it rather than going
back to the template. If no analogue exists, compose from the shared components in
`src/app/shared/components/`. Never introduce a second design language.

Neither sibling is ever edited from here.

## Hard rules

1. **Never send a tenant scope, with exactly one exception.** No `tenant_id` in a payload, no
   `?tenantId=` filter, no `X-Tenant-ID` header. The acting tenant is a JWT claim resolved
   server-side by `InitializeCurrentTenant`. *(The platform admin dashboard's opposite rule does not
   carry over — `tenant_id` is legitimate there and forbidden here.)* Enforced by
   `src/app/core/interceptors/no-tenant-scope.spec.ts`.

   **The exception is the five pre-token auth requests** — login, forgot-password,
   resend-otp-code, verify-otp-code, reset-password. They run before a JWT exists, so there is no
   claim to resolve the store from, and `Modules/Auth/App/Traits/ResolvesTenantAuthContext` falls
   back to an `X-Tenant-ID` header and then to the request's **subdomain**, matched against
   `tenants.code`. With neither it throws and sign-in fails: verified against the deployed API,
   where `POST /auth/login` without the header answers **500** and the same call with
   `X-Tenant-ID: 1` answers the expected **401**. `tenantIdentityInterceptor` owns this and is the
   only file permitted to name the header; it sends nothing unless `environment.tenantId` is set,
   which it need not be when the dashboard is deployed at `<code>.example.com`.
2. **404 means "not found."** The backend returns 404, never 403, for unknown or out-of-scope
   resources — including another tenant's records, which are indistinguishable from missing ones.
   Render a not-found state; never log out on a 404.
3. **403 is a permission error, not a session error.** Toast it; do not log out.
4. **Frontend permission checks are UX, not security.** The server re-checks every request through
   the `tenantPermission:` middleware. A hidden button is not access control.
5. **Money (`DECIMAL(10,2)`) is a string end-to-end.** Never `parseFloat` for arithmetic.
6. **Never hand-write an enum value or permission key.** Import from `@domain/enums` and
   `@core/authorization/permission-keys`. Both are generated.
7. **Never parse a permission key.** They are opaque. The shape is not uniformly `resource.action`:
   `catalog.products.publish`, `inventory.locations.show`, `loyalty.program.activate`,
   `user_groups.show`, `orders.update_status` are all real.
8. **Components never call `HttpClient` directly.** Everything goes through a feature API service
   extending `CrudApiService<T>`.
9. **Never touch tokens or storage outside `core/auth/token.storage.ts`.**
10. **Verify the route file before building a feature.** Resource shapes are irregular: products and
    categories sit under module prefixes (`/product/products`, `/category/categories`), geo under
    `/area/*`, the acting store is the singleton `/me`; some resources use PATCH for
    `toggle-is-active`; oversight resources are index + show only.

## Backend contract essentials

**Guard:** `tenant-api`, JWT bearer (`jwt-strict`), base `/api/tenant/v1/`.

**Login** — `POST /auth/login { identity, password }` (identity is email *or* username/phone).
Errors: `401` invalid credentials (also unknown identity — deliberate anti-enumeration), `400`
blocked, `403` inactive, `429` rate-limited, `422` validation. Password reset uses **`code`**, not
`otp`; change-password uses **`old_password`**.

Three auth paths differ from the admin surface and are easy to get wrong when porting:
`/change-password` (not `/me/change-password`), `/auth/update-fcm-token`, `DELETE /auth/account`.
There is no `get-fcm-token` on this guard, so registered devices cannot be listed back.

**The session payload is incomplete — two backend gaps shape the auth flow:**

1. `POST /auth/login` returns the actor under **`tenant_admin`** (not `admin`), and
   `Tenant\AuthService::login` eager-loads nothing, so `TenantAdminResource`'s `whenLoaded('role')`
   yields **no role at all**. `AuthService.login()` therefore follows a successful sign-in with
   `/auth/get-info`, which does load the role.
2. The role itself arrives through `BaseTenantRoleResource`, which **omits `permissions`** — unlike
   the admin surface's `BaseRoleResource`, which includes it. Only `GET /tenant-roles/{id}` returns
   the list. So a CUSTOM role reaches the client not knowing what it grants.
   `SessionPermissionsHydrator` fetches the list when the actor may read their own role, and
   `PermissionService.has()` runs **permissive** while it is unknown — denying would blank the whole
   application, and the server enforces every request regardless.

Both have patch proposals in `tenant-dashboard-frontend-documentation/backend-patches/`.

**Permissions** arrive on `tenantAdmin.role`:

```ts
{ permission_type: 1 | 2, permissions?: PermissionKey[] | null }   // 1 = ALL grants everything
```

The assignable catalogue for the role editor comes from **`GET /permissions`** (the admin dashboard's
equivalent call is `/tenant-permissions` — the path differs).

**Envelope:**

```jsonc
{ "success": true,  "statusCode": 200, "data": { … }, "message": "optional" }
{ "success": true,  "statusCode": 200, "data": { "data": [], "pagination": { … } } }
{ "success": false, "statusCode": 422, "message": "…", "errors": { "field": ["msg"] } }
```

Lists paginate as `data.data[]` + `data.pagination{total, per_page, current_page, last_page, from, to}`.
`ApiClient` normalizes the `items[]` and `meta` variants too.

**Other conventions:** translatable models take `{locale}.name`/`{locale}.description` for `en` and
`ar`; booleans are `0|1` tinyints; filters are camelCase query params (`?search=&isActive=`); exports
come in an async flavour (`POST /export` → `202 {job_id}` → poll → download) and a synchronous one
(`GET /export` streams the file) — check the route file for which.

**Presigned upload:** `POST /presigned-upload` → `{ upload_url, s3_key, … }`; `PUT` the file, then
submit `s3_key`/`upload_group_uuid` with the entity payload. 10-minute URLs, 5 MB per file, 10 files
per batch; enforce client-side before requesting a URL.

## Generated code

```bash
bun run gen:types
```

```bash
bun run gen:types:check
```

`scripts/generate-backend-types.mjs` resolves the backend as `--backend <path>` >
`$BACKEND_REPO_PATH` > `../Laravel-Multitenancy-Ecommerce-Single-DB` > `./Laravel-…`, and emits:

- `src/app/domain/enums/*.ts` — 131 enums, each with a const object, value union, label map and type
  guard, preserving int vs string backing (110 int, 21 string)
- `src/app/core/authorization/permission-keys.ts` — the 259-key `PermissionKey` union

**These files are committed and must never be hand-edited.** Re-run after any backend change; the
banner records the backend commit the output was generated from.

Two enum names collide across modules and are auto-prefixed: `PaymentStatus` (→ `OrderPaymentStatus`,
`PaymentPaymentStatus`) and `Gender` (→ `TenantAdminGender`, `VendorAdminGender`).

`tenant_acl.php` files come in **three shapes**, all handled by the parser, and a fourth will fail
loudly rather than silently emitting a truncated key:

- normal: `['key' => 'orders.show', 'name' => …]`
- `array_map` over an action list with a concatenated prefix (GiftCard)
- the key as the array key, with no `'key' =>` entry (Storefront)

**`currencies.show` is enforced but uncatalogued.** `Tenant\CurrencyController` gates on it while
`Modules/Currency/config/` ships no `tenant_acl.php`, so it never appears in `GET /permissions` and
cannot be granted to a CUSTOM role. It is carried in `ENFORCED_UNCATALOGUED` in the generator and
exported as `UNCATALOGUED_PERMISSION_KEYS` so the role editor excludes it from the matrix.

## Surfaces with no permission gate

Do not invent one for these; gating them breaks screens the operator is allowed to use.

- **Notifications** — every tenant route is `auth:tenant-api` only, no `tenant_acl.php` at all.
- **Geo** (`/area/countries|states|cities`) — the three `*.show` keys exist in `tenant_acl.php` but
  `GeoReadController` applies `auth:tenant-api` only. Country/state/city dropdowns appear inside
  branch, customer and shipping forms; hiding them from a role that merely lacks an unenforced key
  would break forms that same role may submit.

## Stack

- **Angular 22.1**, standalone components, **zoneless**, `bootstrapApplication()`
- `@angular/build:application` builder (not Webpack), no SSR
- **Vitest** (`@angular/build:unit-test`) — not Karma/Jasmine
- **Bun** (`packageManager: bun`). The admin dashboard uses npm; this repo does not.
- Angular Material/CDK + SCSS, ApexCharts, ngx-translate, signals only (no NgRx)

### Entry points

- `src/main.ts` — browser bootstrap
- `src/app/app.config.ts` — application providers
- `src/app/app.routes.ts` — application routes
- `src/styles.scss` — Tagus port and shared application styling

## Commands

```bash
bun install
```

```bash
bunx ng serve
```

```bash
bunx ng build
```

```bash
bunx ng test
```

Single test file:

```bash
bunx ng test --filter <test-file-pattern>
```

Do not run build or dev-server commands unless explicitly asked.

## State and data patterns

- **Signals** for component and shared state; **RxJS only at the HTTP boundary.** No NgRx.
- Reference data (geo, currencies, colors, tags, configs, `list-dropdown` calls) cached per session;
  entity lists never cached — refetch on navigation and after mutation.
- Lists are **server-side** paginated/sorted/filtered from `Paginated<T>` via `ListPageController`.
- List state lives in the **URL query**, not a store, so a filtered view is shareable and survives
  reload.

## Building a feature

Clone the shape of an existing feature folder; `createCrudRoutes`, `CrudApiService` and
`ListPageController` collapse most of the boilerplate.

```
<feature>.routes.ts        createCrudRoutes({ namespace, permissions, loaders })
<feature>.permissions.ts   const object satisfies Record<string, PermissionKey>
<entity>-actions.ts        shared delete/toggle action factory
models/<entity>-filters.model.ts   FilterSpec + sortable columns
services/<entity>-api.service.ts   extends CrudApiService
services/<entity>-query.util.ts    camelCase filter params, sortBy/sortDirection
pages/<entity>-list-view.ts        column/filter defs, via translatedComputed
pages/<entity>-{list,form,detail}/ component + html + scss + spec
```

Domain models live in `src/app/domain/models/*.model.ts`, not in the feature.

## Definition of done

Guarded routes with `permission` + `breadcrumb` data; typed feature API service **with paths and
verbs verified against the module's `tenant-api.php`**; list screen with server-side paging/filtering
and empty/loading/error states; reactive form with 422 field mapping and unsaved-changes guard;
destructive actions behind a confirm dialog; every action gated by `*appHasPermission` with a
**generated** key; enums rendered from **generated** maps; export wired with the correct mode;
UI reusing the ported shared components; verified in light + dark + RTL on mobile and desktop; unit
tests for the service and component tests for list and form; the feature's i18n fragment merged into
both catalogues; **no `tenant_id`, `tenantId`, or `X-Tenant-ID` anywhere**.

## Relationship navigation

Every record detail page uses `app-detail-tabs`, starting with **Overview**, then a lazy table tab per
related resource whose list supports a verified parent filter. Reuse the canonical list component and
its server paging, filters, actions, states and exports. Register reusable relationships in
`src/app/features/relationships/related-detail-tabs.ts` — only after verifying the relationship in
the backend model, controller whitelist, filter class and resource. Missing API support is an open
question in the plan, never an unfiltered table or a guessed endpoint.

Parent scope is immutable: supply `RELATED_LIST_SCOPE` and pass it as `fixedFilters` to
`ListPageController`. Apply it to every fetch and export, hide its filter controls, and reset list
query params when switching tabs. Note that `tenantId` is never a scope key here.

Wherever a model reference is displayed, link its label to the implemented detail route by the real
model id, using `app-entity-link` or `DataTableColumn.reference`; destinations live in
`shared/utils/entity-destinations.ts`. Preserve readable text for missing ids, unknown polymorphic
actor types, unimplemented destinations, and denied show permissions — on this surface a platform
admin, vendor admin or customer actor is real but has no tenant-side page to link to.

## UX polish and motion

Apply dashboard fixes to other screens that use the same pattern. Prefer the shared date, time,
date-time and date-range controls, searchable entity pickers backed by authorized lookups, and
responsive filter rows below the title when the controls need labels. Keep record IDs visible in
tables when the API supplies them. Display settings by readable name and value, keep metadata
together, and use add/remove rows for editable lists such as social links. Use shared field styling
and theme typography, and trace setting values through persistence to their consumers.

Audit the screen and its shared components before changing them: hierarchy, spacing, typography,
action clarity, long content, mobile layout, and loading/empty/error/disabled states. Preserve public
APIs, signals, reactive forms, data logic, permissions, paging and URL state.

- Reuse the palette, type scale, spacing, radii and semantic tokens in `src/styles/_tokens.scss`.
  Roles are semantic, not chromatic (`--appPositiveColor`, `--appBorderColor`, `--appRadiusCard`);
  dark values live in that file's `body.dark-theme` block, so consumers never write their own.
- Use the shared `src/styles/_motion.scss`. Keep route entry brief, data rows stable, hover movement
  limited to actionable elements. Avoid `transition: all` and perpetual decorative motion.
- Respect `prefers-reduced-motion`; maintain visible focus, touch usability, English/Arabic wrapping,
  RTL direction, and light/dark contrast.
- Report unperformed visual checks honestly.
