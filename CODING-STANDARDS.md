# CODING-STANDARDS.md — Tenant Dashboard Frontend

The binding conventions of this repository, distilled from what is actually
enforced in code (audited 2026-09-15). CLAUDE.md covers backend-contract rules;
this file covers UI/UX and component authorship.

## Design system
- One system only: the Tagus port. Every visual value is a token from
  `src/styles/_tokens.scss` (86 semantic custom properties, light + dark via
  `body.dark-theme`). Zero hardcoded hex/px/shadow literals in component styles.
  The two sanctioned exceptions are data-driven runtime colors
  (`[style.background-color]="value.color_hex"`).
- Components consume semantic tokens (`--appBorderColor`), never primitives.
- Overlays (menus, selects, snackbars, dialogs) render in the CDK overlay
  container — style them ONLY via `panelClass` + rules in
  `src/styles/_overlays.scss`. Never `::ng-deep` into overlay content.
- Motion: 120–200ms state changes, 200–300ms entrances (see `_motion.scss`);
  every animation carries a `prefers-reduced-motion: reduce` guard.

## Components
- Standalone, `ChangeDetectionStrategy.OnPush`, signals for local state,
  `computed()` for derived values, `input()`/`output()` — never decorators.
- `inject()` over constructor injection; zero parameter injection.
- No HTTP or business logic in components — feature API services extend
  `CrudApiService<T>`; components receive data and emit intent.
- Every `@for` gets a stable `track` (never `$index` for identity-bearing rows).
- Templates bind only class members (AOT): helpers called from templates must
  be `readonly` fields; config objects passed to inputs must be stable consts.
- RxJS: `takeUntilDestroyed(this.destroyRef)` on every manual subscribe;
  subscribe objects carry both `next` and `error`; lookups degrade gracefully
  (empty list / `#id`), they never toast.

## Loading, empty, error
- Loading is a skeleton (`app-loading-block`), never a spinner.
- Use the `list-page` scaffold: it owns loading / error / not-found / filtered-
  empty / empty states. Do not hand-roll state switches in feature pages.
- 404 renders a not-found state (never logout); 403 toasts (never logout).

## Forms
- Reactive forms; submit via `createAsyncFormSubmit`; 422 mapping via
  `mapLaravelErrorsToForm` with dotted-key passthrough (`ar.slug`).
- Field errors: `<p class="app-field-error" id="…-error" role="alert">` with
  `aria-invalid` + `aria-describedby` on the input. `password-field` carries
  its own wiring via its `[error]` input.
- Money is string end-to-end; never `parseFloat` for DECIMAL values.

## Tables & responsive
- `data-table` provides the contained horizontal scroll at EVERY width —
  never scope overflow rules to media queries. Mobile card stack goes through
  `.tagus-table-cards`, not per-page markup.
- Touch targets ≥ 44×44px (WCAG 2.1 AA); icon-only buttons always carry
  `aria-label` (bound `[attr.aria-label]` counts).
- Tables: `<th scope="col">`, table `aria-label`, real thead/tbody (data-table
  does this; cell templates only fill cells).
- Tables with thumbnails place the Image column immediately after ID. Use
  `app-media-cell` with `layout="image"` for previews and missing-image states.

## i18n & permissions
- Every user-facing string through ngx-translate; en/ar leaf parity mandatory
  (scripts/check_i18n_parity.py + check_i18n_usage.py from the admin-dashboard
  skill directory).
- Permissions via `*appHasPermission` and generated keys from
  `@core/authorization/permission-keys`; never hand-written, never parsed.

## Generated files
- Run `bun run gen:types` for enum or tenant ACL changes. Use
  `bun run gen:types:check --permissions-only` to verify just the tenant keys.
- Run `bun run gen:icons` for icon changes in the app or dashboard-core.
  CI runs `bun run gen:types:check` and `bun run gen:icons:check`.

## Verification gates (in order)
1. `node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`
   (necessary, NOT sufficient — templates surface errors only at ng build)
2. `npx ng build` (the deploy — Caddy serves dist/ directly)
3. `npx ng test --filter "Name1|Name2"` for targeted specs; full suite when
   shared code changed
4. Live verification on http://127.0.0.1:8903 (same dist + API proxy).
   The public domain serves CF-cached chunks (max-age=14400) that lag the
   build — purge CF or verify locally.
