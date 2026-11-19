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

## `StoreProductPriceRequest` accepts a variant from any store

`Modules/Pricing/App/Http/Requests/Tenant/ProductPrice/StoreProductPriceRequest` validates:

```php
'variant_id' => ['required', 'exists:product_variants,id'],
```

The rule is not tenant-scoped. `ProductPriceController` stamps `tenant_id` and `vendor_id` from the
auth context on the way in, and `requireTenantOwnership()` guards `show`, `update` and `destroy` —
but `store` does none of that for the variant itself. So a store can create a price row that points
at another store's variant. The row is then owned by the creating store, and the index scope hides
it from the store that owns the variant.

Every comparable request in the codebase already does this correctly. `StoreInventoryAdjustmentRequest`
uses a closure that checks `product_variants.tenant_id`, `StorePriceListRequest` scopes its
`user_groups` lookup the same way, and `AddMembersRequest` scopes `users`. Pricing looks like the one
that was missed.

**Proposed change.** Scope the rule the way the inventory request does:

```php
'variant_id' => [
    'required', 'integer',
    function (string $attribute, mixed $value, Closure $fail) use ($tenantId) {
        $exists = DB::table('product_variants')
            ->where('id', $value)
            ->where('tenant_id', $tenantId)
            ->exists();

        if (! $exists) {
            $fail('The selected variant does not belong to this tenant.');
        }
    },
],
```

`UpdateProductPriceRequest` has the same unscoped rule on its `sometimes` branch and needs the same
treatment. The dashboard cannot close this: its variant picker only ever offers the acting store's
own variants, but the endpoint is what enforces it.

---

## Both `PriceList` and `UserGroup` creates answer with a message, not the record

`PriceListController::store` and `UserGroupController::store` call
`messageResponse($this->createdMessage(), true, 201)` instead of returning the new resource, unlike
every other create on this surface.

The practical cost is small but real: there is no id to navigate to, so a successful create returns
to the list rather than opening what was just made. For a price list that is a second click before
its items can be added, which is the whole point of creating one.

**Proposed change.** Return the created resource, matching `handleStore()` and the rest of the API.
The dashboard already handles both shapes, so this is safe to change.

---

## `VendorAddressController::show` turns every failure into a 404

```php
public function show(int $id): JsonResponse
{
    try {
        $address = $this->vendorAddressService->findOneByTenantId(...);
        return $this->successResponse(new VendorAddressResource($address));
    } catch (\Exception $e) {
        return $this->errorResponse([$e->getMessage()], __('...not-found'), 404);
    }
}
```

The `catch` is on bare `\Exception`, so a database error, a null relation or any
other genuine fault is reported to the client as "not found". A store looking at a vendor address
that fails to load has no way to tell a missing record from a broken one, and neither does anyone
reading the logs from the client side.

`VendorPayoutAccountController::show` does the same thing. The vendor index methods are better
behaved — they catch and return 500.

**Proposed change.** Catch the not-found case specifically (`ModelNotFoundException`, or whatever
`findOneByTenantId` throws when the row is absent) and let everything else fall through to the 500
handler.

---

## The provider catalogue is unreachable from the tenant guard

**Where.** `Modules/ShippingProvider/routes/tenant-api.php`,
`ShippingProviderService::listTenantProviders`.

**What happens.** `POST /shipping-providers/{providerId}/enable` needs the id of a platform
`shipping_providers` row, but no route on this guard returns that table.
`GET /shipping-providers` queries the *binding* table with `tenantId` merged into the filters, so it
answers only with providers the store has already enabled — by definition never the one being
looked for.

**Why it matters.** A store operator cannot discover a carrier's id without asking a platform
administrator out of band. The dashboard presents a numeric id field with a hint explaining exactly
that, because an empty picker would be worse; but the honest control still cannot be filled in from
inside the product.

**Proposed change.** Add a read-only catalogue route on the tenant guard — say
`GET /shipping-providers/available`, gated by `shipping-providers.show`, returning
`{id, code, name, supports_labels, supports_tracking}` for active platform providers, optionally
excluding the ones already bound. The client would replace the id field with a picker and drop the
explanatory hint.

---

## Two rate-quote filters are implemented but never forwarded, and one forwarded filter does not exist

**Where.** `Modules/ShippingProvider/App/Http/Controllers/Tenant/ProviderRateQuoteController::index`
and `Modules/ShippingProvider/App/Filters/ProviderRateQuoteFilter`.

**What happens.** The controller whitelists `['search', 'providerId', 'isActive', 'dateRange']`.
`ProviderRateQuoteFilter` implements `search, providerId, shipmentId, currencyId, amountRange,
dateRange` — there is no `isActive` method, so that key is forwarded and silently dropped, while
`shipmentId` and `currencyId` are implemented and never reachable.

**Why it matters.** A shipment's detail page cannot show the quotes recorded against it: the only
way to scope quotes to a shipment is `shipmentId`, which the controller never passes through. The
dashboard therefore has no quotes tab on a shipment, and offers no "active" filter, because it would
appear to work and do nothing.

**Proposed change.** Swap `isActive` for `shipmentId` and `currencyId` in the controller's
`$request->only(...)` list. Both filter methods already exist and need no new code.

---

## A flash sale's image can never be changed

**Where.** `Modules/FlashSale/routes/tenant-api.php`,
`Modules/FlashSale/App/Http/Requests/Tenant/UpdateFlashSaleRequest`.

**What happens.** The update request validates
`image => ['sometimes', 'image', 'mimes:jpeg,png,jpg,webp', 'max:5000']`, but the route is
`Route::put('/{id}', 'update')` and PHP does not parse a multipart body on a `PUT` — `$_FILES` stays
empty, so `$request->file('image')` is always null. There is no `POST /flash-sales/{id}` +
`_method=PUT` spoof route to use instead, which is how the rest of the platform handles file
updates.

**Why it matters.** A banner set at creation is permanent. The dashboard does not offer a file input
on the edit form, and says why, because a control that silently discards the chosen file is worse
than no control.

**Proposed change.** Add `Route::post('/{id}', 'update')` alongside the `PUT`, matching the
convention other modules use for multipart updates. The client would then send
`POST` + `_method=PUT` with the file, exactly as the existing `CrudApiService.updateMultipart`
helper already does.

---

## A refused flash-sale transition is reported as 404

**Where.** `Modules/FlashSale/App/Services/FlashSaleService::activate|end|cancel` and
`Modules/FlashSale/App/Http/Controllers/Tenant/FlashSaleController`.

**What happens.** Each lifecycle method re-checks the status under a row lock and throws a plain
`Exception` when the transition is not allowed. The controller catches `\Exception` and routes it
through `handleNotFoundException`, so "this sale is already ended" comes back with the same status
code as "no such sale".

**Why it matters.** The client cannot tell a stale page from a missing record. It currently reports
a 404 from these three routes as "that is no longer possible" and re-reads, which is right in the
common case and wrong if the sale really was deleted.

**Proposed change.** Throw a dedicated exception for the invalid-transition case and answer **422**,
as `Modules/Promotion` already does with `PromotionActivationException`. The two modules disagree
today, and promotions has the better shape.

---

## Recommendation pins can be written but never read

**Where.** `Modules/RecommendationEngine/routes/tenant-api.php`.

**What happens.** The module ships `GET recommendations/exclusions` but no `GET
recommendations/pins`. A pin is created with `POST recommendations/pins` and removed with `DELETE
recommendations/pins` — both keyed by `{product_id, related_product_id, placement}` in the body —
and there is no way to ask which pins exist.

**Why it matters.** An operator cannot see what they have pinned, cannot audit it, and cannot
unpin anything without remembering both product ids and the placement. The dashboard's pins tab
says so explicitly and offers a pin/unpin form over the same composite key, because a table that
could only ever be empty would be worse.

**Proposed change.** Add `GET recommendations/pins`, gated by `recommendations.show`, returning
`{id, product_id, related_product_id, placement, sort_order}` — mirroring `listExclusions`, which
already has exactly this shape.

---

## The gift-card export queues a job nothing can collect

**Where.** `Modules/GiftCard/routes/tenant-api.php`,
`Modules/GiftCard/App/Services/GiftCardService::requestExport`.

**What happens.** `POST /gift-card-exports` dispatches `ExportGiftCardsJob` and answers
`202 {export_id}`. There is **no status route and no download route** on this guard to follow that
id with.

**Why it matters.** The operator is told an export was queued and then has no way to learn whether
it finished or to fetch the file. This is the same gap the invoice export has, and the dashboard
handles it the same way: the action stays, because the job does real work and a store may collect
the output elsewhere, but the confirmation says plainly that the file is not delivered here.

**Proposed change.** Add `GET /gift-card-exports/{id}/status` and
`GET /gift-card-exports/{id}/download`, gated by `gift-cards.export`, matching the async export
contract the platform already uses elsewhere (`202` → poll → download). The shared
`ExportButtonComponent` would then drive it with no feature-specific code at all.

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
- **Inventory disagrees with itself about the page-size parameter.** `InventoryLocationController`
  goes through `BaseController::handleIndex`, which reads `per_page` (default 10). The balance,
  adjustment and movement controllers are hand-written and read `perPage` (default 15). Both work;
  the client sends whichever each endpoint expects. Worth aligning if the module is ever revisited,
  because the mismatch is silent — sending the wrong key yields the default page size rather than an
  error.
- **Inventory location names nest the locale under the field** (`name.en`, `name.ar`) where every
  other translatable request on this guard nests the field under the locale (`en.name`). The client
  handles it; it is the only form in the dashboard that does.
- **`ProductPriceResource` exposes `is_active` but nothing can set it.** Neither the store nor the
  update request accepts the field and there is no toggle route, yet `active` is a working index
  filter. A price is created active and stays that way as far as the dashboard is concerned.
- **Three different shapes for an enum.** `InventoryLocationResource` emits
  `type: { value, label }`; `ProductPriceResource` emits flat `type` and `type_label`; most other
  resources emit a bare scalar. Each client model records which one it receives.
- **Vendor addresses have no ACL key**, resolving the open question about them.
  `VendorAddressController` gates on `tenant-vendors.show`, so seeing a vendor means seeing where it
  ships from. Payout accounts do have a key of their own. That asymmetry is deliberate-looking and
  the client follows it.
- **The tenant guard exposes `GET /users/tenant/{tenantId}`**, which 404s unless the id equals the
  acting store's — the plain index is already scoped. It is an admin-surface route that came along
  for the ride; the client does not call it, because doing so would mean putting a tenant id on the
  wire for no gain.
- **`UpdateUserRequest` has its `username` rule commented out**, so a username cannot be changed
  after creation. The form shows the field read-only on edit rather than letting an operator type
  into something the server discards.
- **`UpdateUserRequest` marks `phone`, `is_active` and `blocked` as `required`**, so even a one-field
  edit has to resend all three. Not wrong, but it makes `PUT` a full replace in practice rather than
  the partial update the `nullable` name field implies.
- **Vendor payout references are masked inside the resource** and no route returns the full value on
  this guard. The screen says so explicitly, because a masked string that looks like an account
  number invites someone to try using it.
- **The tenant vendor address controller returns the `Admin` resource class**
  (`Modules\Vendor\App
esources\Admin\VendorAddress`). The shape happens to suit, but it is why
  `tenant_id` appears on a tenant-guard payload at all.
- **Two shipping list routes are gated by nothing.** `GET shipping/zones/{zone}/methods`
  (`ShippingMethodController::listForZone`) and `GET shipping/methods/{method}/rates`
  (`ShippingRateController::listForMethod`) appear in no `only()` list, so they require
  authentication and nothing more, while the flat indexes beside them require
  `shipping-methods.show` / `shipping-rates.show`. The dashboard uses the gated flat indexes with
  `shippingZoneId` / `shippingMethodId` instead, so what a screen shows stays in step with what the
  role holds.
- **`Route::apiResource('shipping/zones', …)->whereNumber('zones')` constrains a parameter that does
  not exist** — the generated parameter is `zone`, singular. Harmless today, because every id the
  client sends is numeric, but the constraint is not doing what it reads as doing.
- **Every shipping index hardcodes `paginate(15)`.** Zones, methods, rates, shipments, provider
  bindings and rate quotes all ignore `per_page` and `perPage`. `page` is still honoured, so the
  pager works; the client omits the size parameter and offers no size selector rather than
  pretending otherwise. Same situation as the orders index.
- **A shipment event applies no transition rule.** `AddShipmentEventRequest` validates `status`
  against `ShipmentStatus::values()` and nothing else, and `UpdateShipmentRequest` is the same. That
  looks deliberate — a carrier feed is a log, and events can arrive out of order — so the client
  offers every status rather than inventing a state machine the server does not have.
- **`ShipmentFilter::vendorId` is implemented but not whitelisted** by
  `ShipmentController::index`, so a marketplace store cannot narrow shipments to one vendor.
- **Shipment labels return an unpaginated collection** where every other list on these two modules
  paginates. The client models them as a plain array.
- **`shipping-providers.enable` gates three actions** — `enable`, `activate` and `deactivate` — so
  there is no separate key for turning a carrier off. Worth knowing when reading the catalogue,
  since the key's name suggests one action.
- **`coupons.redemptions.show` has three segments** and gates only the nested redemptions route, so
  a role can read coupons without seeing who redeemed them. `coupons.export` is likewise separate
  from `coupons.show`. Both are reasonable; neither is inferable from the key's spelling.
- **`CouponFilter` implements `isStackable` and `expired`, which the coupon index never forwards.**
  `expired` *is* forwarded by `exportFilters`, so it is reachable only through the export. The
  client offers neither control, because a filter that silently does nothing is worse than none.
- **Coupon `isActive` and `active` are different questions.** The first reads the flag; the second
  also requires the `starts_at`/`ends_at` window to contain now. Both are whitelisted, and the two
  are easy to mistake for each other.
- **Promotion `type`, `condition_type` and `reward_type` are free strings** (`string|max:100`) with
  no catalogue anywhere on this guard, and `payload_json` is `nullable|array` with no declared
  shape. The dashboard edits the payload as JSON rather than inventing a schema the pricing pipeline
  never agreed to.
- **Neither promotion write request accepts `status: ACTIVE`** — create takes only `DRAFT`, update
  takes draft, ended and cancelled. That is deliberate (activation runs the overlap check) and worth
  knowing before wondering why the status select is missing an option.
- **The two discount modules disagree about lifecycle permissions.** `Modules/FlashSale` gives
  `activate`, `end` and `cancel` a key each; `Modules/Promotion` folds activation into
  `promotions.update`. Neither convention can be inferred from the other.
- **Flash sales nest the locale under the field** (`name.en`), like inventory locations and unlike
  most of the surface, which nests the field under the locale (`en.name`). Two modules now do it
  this way; if a third appears it is probably worth standardising.
- **`FlashSaleProduct` is addressed by `variant_id`**, not by its own row id:
  `DELETE /flash-sales/{id}/products/{variantId}`. The row's `id` is serialised but is never a path
  segment.
- **The flash-sale products sub-resource has no ACL keys of its own** — reading is
  `flash-sales.show` and both writing routes are `flash-sales.update`.
- **Both recommendation deletes take a request body** rather than a path id, because an exclusion
  and a pin are identified by composite keys. Legal, but unusual enough that a generic
  `delete(path)` helper cannot express it.
- **`GET recommendations/exclusions` answers `{ exclusions: [...] }`** — a named array with no
  `data`/`pagination` envelope and no paging at all, unlike every other list on this surface.
- **`StoreExclusionRequest` validates `product_id` as `exists:products,id` without a tenant
  scope**, where `StoreFlashSaleProductRequest` next door scopes its `variant_id` to the acting
  tenant. A store could therefore exclude another store's product id from its own rails. Harmless in
  effect — the exclusion is written against the acting tenant either way — but inconsistent, and the
  same shape that was closed elsewhere.
- **`recommendation_metrics` is read with a raw query builder**, so `GET
  recommendations/performance` returns `{days, rail, rows}` where `rail` is the serialised PHP enum
  *object* rather than its scalar value. The client ignores that field: the request already knows
  which rail it asked for.
- **This module applies its permission middleware in the route file**, not in the controller
  constructor as every other module on this guard does. Same effect; worth knowing when grepping for
  `tenantPermission` to work out what gates a route.
- **A third endpoint omits `per_page` from its pagination block.** `GiftCardController::index`
  hand-builds `{items, pagination: {current_page, last_page, total}}`, joining the loyalty risk
  alerts and the wallet reconciliation queue. `ApiClient` falls back to the row count, so the client
  restores the requested size with `withRequestedPageSize`. Worth aligning if the module is ever
  revisited.
- **Gift-card enums are serialised twice**: `status` / `status_id` and `type` / `type_id`, where the
  bare name is `strtolower($case->name)` and the `_id` is the backing integer. The client reads the
  `_id` fields, since those are what the generated enums describe. No other module on this surface
  does this.
- **A gift card is addressed by `public_id`, a UUID**, and the resource never exposes a numeric id —
  so `createCrudRoutes` and `numericRouteId` do not apply to this feature at all.
- **`masked_code` is the only form of the code the API returns.** There is no route that reveals the
  full value, which is correct, and worth stating so nobody goes looking for one.
- **A gift-card adjustment amount is signed** (`decimal:0,2|not_in:0,0.00`), so a negative claws
  credit back. It is the only amount on this surface where a leading `-` is meaningful.
- **`gift-card-policies/{type}` 404s when no policy row exists**, rather than returning a default —
  but `update` is an upsert. The client reads that 404 as "not configured yet" and offers a blank
  form, because the alternative is an operator who cannot create the policy the API will happily
  accept.
- **Policy flags round-trip asymmetrically**: `GiftCardPolicyResource` casts them to booleans, while
  `UpdateGiftCardPolicyRequest` wants `integer|in:0,1`. Sending back what was received is a 422.
- **`gift-cards.liability-report` is the only permission key on this surface with a hyphen inside a
  segment.** Another reason keys are opaque and never parsed.
- **`GiftCardFilter` implements `purchaserUserId`, `ownerUserId`, `orderId`, `amountRange` and
  `dateRange`**, all reachable because the controller forwards `request()->all()`. The list is
  ordered by `latest()` and reads no `sortBy`, so nothing on this resource is sortable.
- **`LoyaltyException` has no renderer.** `bootstrap/app.php` registers one for `WalletException`
  (commented API-001) and none for Loyalty, so every domain refusal on this module — including
  "this store has no loyalty program", thrown by `showProgram` as a `LoyaltyIneligibleException`
  that declares 422 — reaches the client as a generic **500**. A store that has never set the
  programme up is therefore indistinguishable from a broken server, and the programme page has to
  offer both the retry and the setup form rather than claim to know which happened. This is the one
  loyalty finding worth patching first; the fix is a two-line renderer beside the wallet one.
- **Every loyalty list omits `per_page`** from its hand-built `{items, pagination: {current_page,
  last_page, total}}` block — nine endpoints, joining the gift-card index, the risk-alert list and
  the wallet reconciliation queue. `withRequestedPageSize` restores it client-side.
- **Two loyalty show routes answer `{}` with a 200 instead of 404** — `GET /loyalty/accounts/{uuid}`
  and `GET /loyalty/exports/{uuid}`. The services return an empty array for a missing record, so
  "not found" and "found nothing" are the same response and the client detects it by the absent
  `public_id`.
- **`GET /loyalty/program/versions/{version}` returns only `{public_id, version_number}`** — the
  rules the version exists to carry are not readable one at a time. The list row is the only place
  they appear, so no screen calls the show route.
- **`GET /loyalty/tiers/{tier}` omits `status` and `sort_order`** and returns
  `qualification_metric` as a **key string** while the list returns it as an integer. The edit form
  therefore cannot prefill the position and must omit the metric from its update payload, or it
  would silently rewrite the tier's qualification rule with the control's default.
- **`GET /loyalty/reconciliation` is a read that writes.** `reconcileTenant` walks every account,
  records a mismatch row per drift and resolves risk alerts that no longer drift. A `GET` with side
  effects is safe to re-run but is not safe to prefetch, so the dashboard puts it behind an explicit
  confirmed button and never calls it on page load. Worth moving to `POST`.
- **A loyalty decision requires the operator's own password** (`current_password:tenant-api`) on top
  of `accounts.approve-large-adjustment` — the only step-up re-authentication on this surface. The
  service also refuses self-approval outright, whatever the role grants.
- **`StoreExportRequest` validates `report_type` as `integer|min:1`**, but
  `GenerateLoyaltyExportJob` only knows four values. Anything else is accepted with a 202 and then
  fails inside the job with an `InvalidArgumentException` the operator never sees. An `in:1,2,3,4`
  would turn that into a 422.
- **The loyalty export flow is complete but shaped differently from every other async export here**
  — `{public_id, status, download_available, row_count, expires_at}` where the shared export button
  expects `{job_id, estimated_count, requested_at, completed_at}`. The reports page polls it itself
  rather than inventing the four missing fields.
- **Loyalty tier `translations` is a list of `{locale, name, description}` rows**
  (`required|array|min:1`), not the `{en: {...}, ar: {...}}` locale map the rest of this surface
  uses — and only **one** locale is required, where every other translatable resource requires both.
- **`LoyaltyTierService::list` and the version list accept a `$filters` array and never read it.**
  Both apply a fixed order (`sort_order`, `version_number`) and paginate. Offering filter controls
  there would offer controls that do nothing.
- **`listAccounts` reads `$filters['tier_id']` in snake case**, where the rest of this surface uses
  camelCase query params. It compares the numeric column, and the numeric id is only on the wire at
  all because the loyalty models declare no `$hidden` — every route is keyed by `public_id`.
- **The wallet export has no download.** `GET /wallet/exports/{uuid}/download` calls
  `WalletReportingService::downloadExport`, which returns the export **model as JSON** — the same row
  `showExport` answers, plus a 404 when the status is not `COMPLETED`. `storage_disk`, `file_path`
  and `checksum` are server-side storage details; there is no stream, no signed URL and no temporary
  link anywhere on this guard, so a tenant admin cannot actually obtain the file the job wrote. The
  dashboard polls to completion and reports the row count and checksum rather than offering a button
  it cannot honour. The fix is either a `Storage::download($disk, $path)` response or a temporary
  signed URL.
- **The wallet adjustment's idempotency key is an `Idempotency-Key` header**, validated in
  `withValidator` and reported as a 422 on a field named `idempotency_key` that no payload ever
  contained. Loyalty's equivalent is a body field and gift cards' is another body field, so all three
  adjacent modules disagree. The 422 field name is the part worth fixing: a client that maps
  validation errors onto form controls looks for a control that cannot exist.
- **Three adjacent modules sign an adjustment three different ways.** Wallet sends a **positive**
  amount plus a `direction` enum; loyalty sends **signed** points; gift cards send a **signed**
  decimal. Each is defensible alone; together they are a trap when porting a screen.
- **One wallet module serialises enums three ways.** The account and ledger payloads are hand-built
  and wrap each enum as `{value, name, label}` with a **server-localized** label; the adjustment,
  case and export lists return raw Eloquent models, so the same enums are bare integers there; and
  `POST /wallet/exports` answers the status as the enum case **name** (`QUEUED`). A client reading
  one screen's shape on another gets `null`.
- **`WalletException`'s renderer puts `errors` as a list of error codes**, not a field map:
  `{"errors": ["wallet-close-blocked"]}`. That is fine for display — the `message` is already
  localized — but it does not fit the `{field: [messages]}` contract every other 422 on this guard
  uses, so nothing can be attached to a form control.
- **Two wallet filters are implemented but unreachable.** `WalletAdjustmentRequestFilter` implements
  `walletAccountId` and `dateRange`, and `WalletReconciliationCaseFilter` implements
  `walletAccountId`, but the controllers forward fixed `$request->only` whitelists that omit all
  three. The consequence is that there is no per-account view of either adjustments or cases — the
  query support exists, the plumbing does not.
- **Reading the wallet adjustment queue is gated by `wallet.adjustments.approve`**, not by
  `wallet.adjustments.request`, so a role that may raise an adjustment cannot necessarily see the
  list of them — the opposite of loyalty, where `accounts.adjust` covers both. Worth confirming this
  is deliberate.
- **The reconciliation case payload carries only the numeric `wallet_account_id`**, while every
  account route is keyed by UUID — so a case cannot be linked back to the wallet it belongs to. A
  `wallet_account_public_id` on the case resource would close the loop.
- **`wallet.accounts.close` covers both `begin-closing` and `close`**, while freeze and unfreeze get
  a key each. The close preconditions (zero posted, zero held, no pending adjustment, no open case)
  are only partly visible to the client: the first two are on the account payload, the other two are
  not, so a legitimate-looking close can still answer 409.
- **`SettlementResource` drops the lines it was asked to load.** `SettlementController::show`
  eager-loads `['lines', 'payouts']` and the resource serialises neither, so the breakdown behind
  `gross_amount` / `commission_amount` / `net_amount` is not readable from the tenant guard at all —
  and the eager load is pure cost with no effect. A vendor disputing a statement cannot be shown what
  it is made of. Adding `'lines' => SettlementLineResource::collection($this->whenLoaded('lines'))`
  would close it; this is the most consequential gap in Phase 7.
- **Two more exports queue a job and answer 202 with a message only** — `POST /commissions/export`
  (`ExportVendorStatementJob`) and `POST /settlements/export` (`ExportSettlementStatementJob`).
  Neither returns a job id, and neither module has a status or download route, so the file cannot be
  collected from the dashboard. That is now **four** such exports across the surface (gift cards,
  loyalty's is complete, wallet's is half-complete, and these two), each shaped differently.
- **`StoreCommissionRuleRequest` reports its multi-scope error on a synthetic `scope` field.** The
  rule has three nullable scope columns and `withValidator` rejects more than one being set, but the
  422 names a field no payload ever contained, so a client mapping validation errors onto form
  controls drops it. The dashboard aliases `scope` onto `vendor_id` to keep the message visible.
- **Every manual commission adjustment type requires a reason**, but `rules()` marks `reason`
  nullable and only `withValidator` enforces it — for correction, goodwill *and* manual, which are
  exactly the three types an operator may write (refund and return are `systemOnly()` and rejected).
  In practice `reason` is required and the rule set says otherwise.
- **Three commission filter classes implement `tenantId`** (`OrderItemCommissionFilter`,
  `CommissionRuleFilter`, `CommissionAdjustmentFilter`) and three settlement ones do too
  (`SettlementFilter`, `PayoutFilter`, `TenantVendorSettlementSettingFilter`). The controllers
  forward `$request->query()` wholesale, so all six are reachable from the tenant guard. They are
  harmless — every base query is scoped by the JWT's tenant *before* filtering, so the parameter can
  only narrow to nothing — but they are dead weight on this guard and worth removing, because their
  presence invites exactly the mistake the guard is built to prevent.
- **Approving a settlement answers a `Payout`, not the settlement.** That is defensible (approval is
  the act that creates the payout) but it is the only write on this surface whose response type
  differs from its subject, and it is easy to miss.
- **`POST /settlements/generate` answers 200 with a message and no `data`** when the window holds no
  activity, and 201 with the statement otherwise. Two shapes from one route; the client reads the
  absent payload as "nothing to settle".
- **A settlement adjustment does not adjust that settlement.** `POST /settlements/{id}/adjust` is
  vendor- and currency-scoped and lands in a future period (BR-SP-005); the path id is only checked
  for tenant ownership. The controller says so in a comment, which is the only place it is written
  down — it belongs in the API reference.
- **`SettlementPayoutException` renders itself** (409 for invalid transitions, 422 otherwise) with
  `errors` keyed by a **stable error code** rather than by a field:
  `{"settlement.invalid-transition": ["…"]}`. That is a third `errors` shape on this surface, after
  Laravel's `{field: [messages]}` and Wallet's bare list of codes.
- **`payouts.retry` is the only payout transition with its own permission key**; the other six share
  `payouts.update`. Deliberate or not, it means a role can be allowed to re-attempt a failed transfer
  without being allowed to start or complete one.
- **Settlement settings are addressed by vendor id, not by their own id**
  (`GET /settlement-settings/{vendorId}`), and the single `PUT` is an upsert keyed on `vendor_id` in
  the body — so the resource has no create, no per-row update and no delete. Consistent within
  itself, but unlike every other resource on this guard.
- **`commission.manage` gates the commission-rule reads as well as its writes.** A role holding
  `commission.show` can see the commissions but not the rules that decided them, which makes a
  dispute hard to answer. Splitting out a `commission.rules.show` would fix it.

### Phase 8 — Content (FAQs, SEO, storefront, reviews, CMS)

- **`reviews.export` is catalogued but unreachable.** `Modules/Review/config/tenant_acl.php` declares
  the key and no route on this guard references it, so a role can be granted a permission that grants
  nothing. Either add the export route or drop the key; the dashboard renders no export control.
- **Product questions have no permission keys of their own.** `ProductQuestionController` gates read
  on `reviews.show`, publish on `reviews.approve` and answer on `reviews.respond`. A role that may
  moderate reviews therefore also moderates questions, with no way to separate the two.
- **A review's rejection reason is required and can never be read back.** The tenant guard reuses
  `Http/Resources/User/Review/*`, which serialises no reason, no moderator and no moderated-at — so
  the audit trail the reason is collected for is invisible to the surface that collected it.
- **`GET` and `PUT /review-settings` are one controller method** branching on `$request->isMethod`,
  both behind `review_settings.manage`. There is no read-only view of the setting: a role that may
  see whether reviews auto-publish may also change it.
- **The SEO controllers gate whole controllers rather than actions**, so `seo.redirects.manage`
  covers reading the redirect list as well as writing it — the same read/write conflation as review
  settings, in a second module.
- **`PUT /seo-settings` drops nulls before validating**, so a setting cannot be cleared by sending
  `null`; the only way to unset one is to send an empty string, which is a different stored value.
- **Storefront branding round-trips a URL out and a path in.** The resource serialises a full asset
  URL while the request expects a storage path, and no upload route exists on this guard — so the
  dashboard can display the current logo and can only change it by having a path from elsewhere.
- **`home_config` is validated as a flat whitelist**, not per section type, so a `featured_category`
  section may carry a `limit` and a `banner_placement` a `category_id` with no complaint. The client
  prunes each section to the fields its type uses; the server would store whatever it was sent.
- **FAQ `is_active` is `required` on both verbs**, unlike the `nullable` it is elsewhere on this
  surface, so an update that does not mean to touch it must still send it.
- **The three CMS lifecycle routes answer a message, not the page.**
  `CmsPageController::applyTransition` returns `messageResponse(...)` for publish, archive and
  `PATCH /status`, so a client cannot refresh from the response and must re-read. Returning the
  transitioned `CmsPageResource` would remove a round trip from the three most common CMS actions.
- **A new menu item cannot be nested in the same request as its parent.**
  `NavigationMenuRepository::syncItems` reads the surviving item ids, creates the new items *after*
  that, then nulls any `parent_id` outside the survivors — silently. A payload that builds a
  two-level menu in one call therefore comes back flat, with no error. Resolving parents by payload
  index (or returning a 422) would make the outcome match the request.
- **`cms-pages.publish` also gates un-publishing.** The key covers `publish`, `archive` and the
  generic status route, so a role that may take live content down is the same role that may put it
  up. That is a reasonable default, but the ACL comment only mentions publishing.

### Phase 9 — Operations (support, webhooks, logs, notifications, settings, reports, reference data)

- **A support ticket's conversation is unreadable on this guard.**
  `Tenant\SupportTicketController::showWith()` eager-loads `messages` and `attachments`, but
  `Tenant\SupportTicket\SupportTicketResource` serialises neither — so the surface that collects
  the reply can only ever show the original `description`, one `response` string and one
  `image_url`. Either serialise the thread or stop loading it.
- **`support-tickets.update` has no way to clear anything.** Every rule is `sometimes`, not
  `nullable`, so a `response` can be overwritten but never retracted — and an all-empty payload is
  a valid request that still stamps `reviewed_by`/`reviewed_at`. The dashboard refuses to send one.
- **`status` and `priority` are filterable but not sortable on support tickets.**
  `indexSortableColumns()` is not overridden, so the queue can only be ordered by id or timestamps,
  and an unsupported `sortBy` is *silently ignored* rather than rejected — a URL claiming
  `sortBy=priority` would lie.
- **The webhook event catalogue is not exposed.** `WebhookEventCatalog::SUBSCRIBABLE` is a PHP
  `const` array in `App/Support`, so the type generator cannot see it and no route returns it —
  yet `events.*` is validated with `Rule::in(...)`. Every client must therefore hard-code the 16
  strings and re-check them by hand after any backend change. A `GET /webhooks/events` (or moving
  the list into an enum the generator reads) would remove the only hand-maintained list in this
  dashboard.
- **A refused webhook replay is a 404.** `WebhookService::retryForTenant` returns `null` both for a
  delivery that does not exist and for one whose status or whose webhook forbids a replay, and the
  controller maps both to "not found". A 409 for the second case would let a client explain itself.
- **Webhook delivery statuses and attempt triggers are serialised as enum *names***
  (`$this->status?->name`), unlike every other enum on this surface, which sends the int value. Two
  vocabularies for the same concept is a trap for any shared client code.
- **`GET /audit-logs/export` is not an export.** It answers `AuditLogResource::collection(...)`
  capped at 10 000 rows inside the ordinary success envelope: no `Content-Disposition`, no job id,
  nothing to poll. Every other export on this surface streams a file or queues a job, so the shared
  export button cannot drive this one and the dashboard converts the JSON to CSV itself.
- **An audit log's actors are never resolved.** `subject_type`/`causer_type` are raw
  fully-qualified class names with bare ids and no eager-loaded relation, so a row can say what
  *kind* of thing changed and by what *kind* of actor, never which one. Worse, `subjectType` is an
  exact-match filter over a set nothing enumerates, so it cannot be offered as a control.
- **`search-query-log`'s controller hand-builds its filter array**, keeping only `search`,
  `zeroResultsOnly` and `dateRange`. Anything else in the query string is dropped before the
  repository sees it — including `per_page`'s companions — and `zeroResultsOnly` is read with
  `$request->boolean(...)`, so there is no way to ask for "queries that *did* return results".
- **`GET /settings` is the only self-describing resource on this guard**, and it is excellent: each
  entry carries `value`, `type`, `display_name` and `writable`, so a client renders the registry
  without hard-coding keys. It is worth noting as the pattern other settings surfaces should copy
  (storefront's `home_config`, for one).
- **`PUT /settings` refuses a non-writable key by name** (good) but **answers only a message**, and
  `timezone`/`tax_rate` are derived server-side — so every save needs a follow-up read.
- **`GET /settings/export` answers JSON in the shape the platform admin's import accepts**, but the
  tenant guard has no import, so a store can take a snapshot it cannot restore. Either expose a
  tenant-side import that respects the `tenant_writable` whitelist, or say plainly that the
  snapshot is for support hand-off only.
- **A report that has never been generated is a 200, not a 404.** `ReportService::read` matches an
  **exact** `(granularity, period_start, period_end)` snapshot and otherwise answers
  `{available: false, reason: 'not_yet_available'}` — so "no activity" and "not generated yet" are
  indistinguishable, and an arbitrary date range effectively cannot be reported on. A `reason` that
  distinguished the two, or a snapshot lookup that covered a range, would make the screen useful
  beyond whole days/weeks/months.
- **Report period validation is `abort_unless`**, so an invalid `period` or date pair is a bare 422
  with no `errors` body — nothing a client can attach to a field. The dashboard validates client-side
  to compensate.
- **The report export job has its own status vocabulary**: lowercase `queued|processing|ready|failed`,
  against the `QUEUED|PROCESSING|COMPLETED|FAILED|EXPIRED` + `job_id` shape every other async export
  uses. There is **no `download_url`** on the reviewed contract: the finished artifact streams from
  the fixed authenticated `reports/exports/{jobId}/download` route (same `tenant-api` guard +
  `tenantPermission:reports.export`, `Cache-Control: private, no-store`), addressed by job id —
  wrong actor, expired, or unresolved stored scope answer **404**; a missing permission answers
  **403**.
- **The ten report types are a literal array in `ReportsServiceProvider`**, so — like the webhook
  events — they cannot be generated and an unknown type answers `available: false` rather than 404,
  making a typo indistinguishable from an ungenerated report.
- **`Modules/Area`'s tenant index reads `country_id`/`state_id`, not `countryId`/`stateId`**, unlike
  every other filter on this surface, which is camelCase. A camelCase key is silently dropped, so a
  "filtered" child list comes back whole. This dashboard had exactly that bug until Phase 9.
- **There is no `list-dropdown` for geography on the tenant guard**, though there is for currencies,
  and the admin guard has one for both. Any tenant client must therefore project the paginated
  index onto options.
- **`tags` is active-only with no way to ask otherwise**: `TagController::index` merges
  `['isActive' => 1]`, so a retired tag is unreachable — fine, but worth documenting, because the
  same controller on the admin guard does expose the filter.
- **The import-template `download_url` is unusable as a link.** The payload carries a `route()` URL
  whose route sits behind `auth:tenant-api`, so an anchor answers 401; only a token-bearing fetch
  works. Either sign the URL or drop the field.

### Decision recorded: the platform admin's job centre is not ported

`Modules/Core`'s tenant routes expose no job-status endpoint, and the only async work a tenant admin
can start — the async exports, the imports, the report exports — each polls its own module's status
route. There is nothing for a cross-feature "job centre" to read, so the admin dashboard's `jobs`
feature has no tenant counterpart and is deliberately absent rather than stubbed.

## The deployed dev API is older than the backend checkout

Established during the Phase 10 walkthrough, signing in against the dev host in
`src/environments/environment.development.ts` with the credential seeded by
`Modules/TenantAdmin/Database/Seeders/TenantAdminSeeder.php`:

| Observed | Against the sibling checkout |
|---|---|
| `GET /permissions` returns **4** ACL groups | 42 `tenant_acl.php` files, 259 keys |
| Dashboard widget keys answer **404** | `DashboardService` names six |
| `GET /cms/pages`, `GET /support-tickets` answer **500** | both are routed and gated |

The deployment predates a good deal of the tenant surface. Two consequences, and
both matter to anyone repeating the walkthrough:

1. **A screen that renders an error or empty state there is not evidence of a
   client defect.** The walkthrough can verify layout, theme, direction, and the
   loading/empty/error states; it cannot verify populated data.
2. **Client paths must not be "fixed" to match that server.** The route file in
   the checkout is the contract — `CLAUDE.md` rule: *the route file wins*. A 404
   from the deployed host is a deployment lag, not a contract.

Re-deploy the backend from the checkout before reading anything else into a 404
or a 500 on this host.
