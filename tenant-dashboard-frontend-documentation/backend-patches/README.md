# Proposed backend changes

Gaps in the `tenant-api` surface that this application currently works around. Each entry states what
the client does today, what it costs, and the change that would remove the workaround.

Nothing here is a blocker — the dashboard functions as-is — but each one trades correctness or clarity
for a compensating hack that should not outlive the fix.

---

## 1. The signed-in actor's role carries no permission list

**Where:** `Modules/TenantAdmin/App/resources/Tenant/TenantRole/BaseTenantRoleResource.php`

`BaseTenantRoleResource` returns `id`, `name`, `description`, `permission_type` and `admins_count` —
but not `permissions`. It is the shape embedded by `TenantAdminResource`, so it is what `/auth/login`
and `/auth/get-info` deliver. Only `TenantRoleResource` (`GET /tenant-roles/{id}`) includes the list.

The platform-admin surface does not have this gap: `Modules/Admin/App/resources/Role/BaseRoleResource.php`
includes `'permissions' => $this->permissions`.

**Consequence.** A CUSTOM tenant role reaches the client knowing only that it is custom, never which
keys it holds. Gating on that honestly would hide every nav item and every action from every
non-owner. The client therefore runs **permissive** when the list is unknown
(`PermissionService.has()`), so the operator sees actions they may not be allowed to perform and
learns about it from a 403 toast.

**Workaround in place.** `src/app/core/authorization/session-permissions.hydrator.ts` fetches
`GET /tenant-roles/{role_id}` after sign-in and patches the list into the session. This is best
effort only: the lookup is itself gated on `tenant-roles.show`, which a restricted role commonly
lacks, so the case that needs it most is the case where it fails.

**Proposed change.** Add `'permissions' => $this->permissions` to `BaseTenantRoleResource`, matching
the admin surface. The value is already loaded (it is a cast array column on `tenant_roles`), so this
costs no extra query.

**Then delete:** `session-permissions.hydrator.ts` and its spec; the permissive branch and
`isAuthoritative()` in `permission.service.ts`; `tenantAdminWithUnknownPermissions()` in the session
stub.

---

## 2. Login returns the actor without its role

**Where:** `Modules/Auth/App/Services/Tenant/AuthService.php::login`

The method returns `['tenant_admin' => $tenantAdmin, …]` with no relations loaded, and
`TenantAdminResource` wraps `role` in `whenLoaded('role')`. The login response therefore contains no
`role` key at all — not even `permission_type`.

`AuthController::get()` does load it (`->load(['role'])`), which is why `/auth/get-info` works.

**Consequence.** The login body alone cannot authorize anything. Every permission check against it
denies, and the operator would land on an empty shell.

**Workaround in place.** `AuthService.login()` chains a `/auth/get-info` call after every successful
sign-in, costing an extra round trip on the most latency-visible action in the application.

**Proposed change.** Eager-load the relation in `login()`:

```php
return [
    'tenant_admin' => $tenantAdmin->load(['role']),
    …
];
```

**Then delete:** the `switchMap` to `getInfo()` in `AuthService.login()` and the spec case
"completes the identity through get-info because login omits the role".

---

## 3. `currencies.show` is enforced but not catalogued

**Where:** `Modules/Currency/config/` — has `acl.php`, has no `tenant_acl.php`

`Tenant\CurrencyController::__construct` applies
`$this->middleware(['tenantPermission:currencies.show'])->only(['index', 'show', 'listDropdown'])`,
but no `tenant_acl.php` declares the key, so it never appears in `GET /permissions`.

**Consequence.** The key cannot be granted to a CUSTOM role, because the role editor can only offer
what the catalogue returns. Only an ALL role can read currencies — which the store settings screen
needs in order to pick `tenant_settings.currency_id`.

**Workaround in place.** The key is listed in `ENFORCED_UNCATALOGUED` in
`scripts/generate-backend-types.mjs` so it still type-checks, and re-exported as
`UNCATALOGUED_PERMISSION_KEYS` so the role editor excludes it from the matrix rather than rendering a
checkbox that cannot be saved.

**Proposed change.** Add `Modules/Currency/config/tenant_acl.php` declaring the single read key,
mirroring the shape of the other modules:

```php
return [
    'currencies' => [
        'name' => 'currency::app.tenant-acl.currencies.currencies',
        'sort' => 300,
        'permissions' => [
            ['key' => 'currencies.show', 'name' => 'currency::app.tenant-acl.currencies.show'],
        ],
    ],
];
```

**Then delete:** the entry from `ENFORCED_UNCATALOGUED`. The generator's `--check` mode fails as soon
as the key becomes catalogued, which is the reminder to do it.

---

## 4. An unresolvable tenant on sign-in answers 500, not 404

**Where:** `Modules/Auth/App/Traits/ResolvesTenantAuthContext::resolveTenantAuthContext`

The five pre-token auth endpoints resolve the store from `X-Tenant-ID` or the request subdomain, and
throw `TenantNotResolvable` when they can do neither. `bootstrap/app.php` renders that exception as a
uniform **404**, but the deployed API answers **500**:

```
POST /api/tenant/v1/auth/login                       -> 500
POST /api/tenant/v1/auth/login  X-Tenant-ID: 1       -> 401   (expected: bad credentials)
POST /api/tenant/v1/auth/login  X-Tenant-ID: 99999   -> 500
```

**Consequence.** A misconfigured deployment — one served from a hostname with no tenant subdomain and
no configured id — reports a server fault rather than "no such store". An operator who mistypes a
store identifier gets the same 500. Neither is actionable, and a 500 is the one status a client is
expected to treat as "not your fault, try again later".

**Workaround in place.** None on the client; the interceptor sends the header when
`environment.tenantId` is set, and a misconfiguration surfaces as an unexplained 500 at sign-in. This
is the first thing to check when login fails in a new environment.

**Proposed change.** Confirm `TenantNotResolvable` is caught on this path and mapped to 404 the way
it is elsewhere. If the 500 comes from something further in — a null `$tenantAdmin` reaching
`->update()` after a failed `attempt()`, for instance — that is worth fixing on its own.

---

## Observations that are not requests

Recorded so they are not rediscovered as bugs.

- **Sign-in needs the store named.** Unlike every other request on this surface, the five pre-token
  auth paths take `X-Tenant-ID` (or a tenant subdomain). This is correct and necessary — there is no
  JWT claim yet — but it is the one place the "never send a tenant scope" rule does not hold, and it
  is easy to read the rule and conclude sign-in is broken.

- **Geo is auth-only.** `countries.show`, `states.show` and `cities.show` exist in
  `Modules/Area/config/tenant_acl.php`, but `GeoReadController::__construct` applies only
  `auth:tenant-api`. The client deliberately does not gate geo lookups: they appear inside branch,
  customer and shipping forms, and hiding them from a role lacking an unenforced key would break
  forms that role may submit. Either enforcement or removal of the keys would be consistent; the
  current state is merely surprising.
- **Notifications have no keys at all**, by design — every tenant admin owns their own inbox.
- **`storefront.settings.manage` / `storefront.home.manage`** are declared with the key as the array
  key rather than a `'key' =>` entry (`Modules/Storefront/config/tenant_acl.php`). The generator
  handles the shape, but it is worth confirming that the backend's own catalogue merger and
  `TenantRole` permission validation read it the same way — if they do not, no CUSTOM role can be
  granted storefront access.
- **`GiftCard`** builds its keys through `array_map` with a concatenated prefix. Also handled, also
  worth knowing about when reading the catalogue by eye.
