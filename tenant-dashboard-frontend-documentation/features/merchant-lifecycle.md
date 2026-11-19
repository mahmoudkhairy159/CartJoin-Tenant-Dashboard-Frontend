# Recorded merchant progress (Tenant)

Verified backend contract: local checkpoint `d1ec1061e66865fa90efb1ef00a00ddae21001f7`. Admin uses its clean ignored in-repository reference; other staff readers use the same verified source. This development checkpoint does not activate live providers or make business decisions automatically.

## Entry and scope

`/reports/merchant-lifecycle` is a static route before `:type`, authorized by `reports.show`. Generation and private export require the existing `reports.generate` and `reports.export` permissions. Tenant data is fixed by the authenticated tenant. Scope changes discard report/work/download state and cancel old requests.

## Contract and interpretation

Six dedicated endpoints under `/api/tenant/v1/reports/merchant-lifecycle`: GET snapshot, POST generate, GET generations/UUID, POST export, GET exports/UUID and GET exports/UUID/download. Selection is only from_month/to_month (YYYY-MM), at most twelve inclusive UTC months, no future month. Default is the last twelve months including current. An unpublished snapshot is unavailable, not zero activity; server stale and generation states are preserved.

Seven sections retain their independent populations: applications, provisioned businesses, first-approved workspaces, six activation milestones, commercial retention, subscription recovery and coverage. Whole delivery differs from dispatch. A recorded eligible offer does not certify stock/checkout. Observed achievement may lack a supported first-ever clock; only supported samples enter nearest-rank whole-second latency. Server rates are not recomputed in the browser.

Retention has separate inception-population activity and month-zero-active repeat denominators. Twelve offsets preserve incomplete/current/future null rates. Billing episode service_restored is labeled subscription term applied; actual service-access event observations remain distinct and administrative suspension may still block access. Diagnostic coverage is never added as a population or called churn.

## Recovery, privacy and user interface

EN/AR catalogs include RTL-safe month filters, UTC snapshot boundaries, honest loading/error/missing/stale states, accessible section navigation and horizontally scrollable tables. Polling is bounded and cancels slow/stale requests on scope/date change. An exhausted work item does not gain a fresh attempt budget by clicking Generate. Export downloads only a known UUID through the authenticated API, never an arbitrary supplied URL.

The strict mapper retains finite public aggregates only. Contacts, raw source records, merchant IDs, billing/provider references and free-text reasons are not rendered. Vendor inapplicable dictionaries stay empty objects at the wire and normalize without private totals. Actual serialized guarded HTTP/export fixtures are used in tests; synthetic source fixture data is development evidence, not live merchant outcomes.

## Validation checkpoint

Focused API/privacy, queue-state, locale, scope, cutoff and download tests plus app/spec typechecks and final isolated production builds are recorded in backend private capture-runtime manifests. Browser/media acceptance and publication are parent release gates, not implied by this source guide.
