# Tenant Admin Dashboard

The back office a single store operator signs into, for the multitenant e-commerce marketplace.
Angular 22, standalone and zoneless, talking to the Laravel `tenant-api` guard at `/api/tenant/v1`.

## Prerequisites

- [Bun](https://bun.sh) 1.3 or newer
- The Laravel backend checked out as a **sibling directory**:
  `../Laravel-Multitenancy-Ecommerce-Single-DB`

The backend is not a runtime dependency — the dev build talks to a deployed API — but the type
generator reads it, so `bun run gen:types` needs it present.

## Setup

```bash
bun install
```

```bash
bun run gen:types
```

```bash
bunx ng serve
```

The dev server runs on `:4200` and calls the API absolutely and cross-origin; the URL lives in
`src/environments/environment.development.ts`. The production build uses a same-origin relative root.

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
