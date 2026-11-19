# Marketplace operations

Development feature at `/marketplace-operations`; guard: tenant-api. Server source verified in `CartJoin-Backend/Modules/MarketplaceOps/` at829d8c82 and the queue currency refinement479c5c84. No tenant scope is sent in a body, filter or header.

The screen composes the existing Tagus-derived billing cards, filters, semantic tables, forms and action patterns. It reuses shared entity links, local date/time formatting, the localized date/time picker, generated enums and permission keys. It introduces no new palette, typography system or motion. Logical spacing, wrapping and responsive columns support Arabic and narrow screens.

## Operator workflow

1. Read the overview and its projection-pending notice. A missing projection is not a clean performance result.
2. Choose a work queue. Rows contain allowlisted producer metadata, not customer profiles, global document files or payout destinations. Held/failed payout amounts retain their own currency; no mixed total is calculated.
3. Open a concern against a named linked vendor. A queue-sourced case keeps its vendor/source locked. General concerns use a searchable, server-paged participant picker. Explain the concern before opening the case; this does not suspend a vendor or move money.
4. Select a service case to read the latest100 events; load earlier history with the server cursor. Open related order/reviewer records only through their independently guarded destinations.
5. Review the latest response, choose an explicit outcome and explain it. Assignment/due-date changes are separate from warnings. Changing only the reviewer preserves the exact existing deadline. Clearing a deadline requires an explicit date-field change.
6. Publish a bilingual policy version when authorized. Dispatch hours are optional; required evidence types and printed-expiry requirements are explicit. Published versions remain immutable and vendors accept their exact version. Historical order deadlines are not rewritten.

## Contract and permission handling

View permission: `marketplace-operations.show`. New cases require `marketplace-cases.create`; reviews and assignments require `marketplace-cases.review`; policy publication requires `marketplace-policies.publish`. The server independently enforces every action. The screen has loading, empty, error and retry/refresh states and preserves explanations on422/409/network failure.

Case lists and queues use `{items, pagination}` server responses. Case history uses `before_id`/`next_before_id`. Mutation UUIDs remain stable when retrying identical content after a lost response; changed commands get a new key. Duplicate in-flight submissions and older selection/list/queue responses cannot overwrite current state. A queue change removes earlier rows before they can open a concern against the wrong producer. Conflict handling retains the explanation and requires refreshing/reviewing current history before another decision.

Current queues: late dispatch, document expiry, required evidence, participation needing attention, offers under review, open returns and payout exceptions. Under-review offers are not presented as rejected offers. Required evidence needs approved, non-expired metadata with a nonempty file reference and an expiry date where the store requires one.

## Payment and refund reconciliation

Finance read permissions expose the **Payment reconciliation** and **Refund
reconciliation** queues. Open a row to see its status, review reason,
currency and original case history. The payment link filters to the exact
payment, while the refund link opens the exact refund leg. Each link retains
the source record’s own permission check.

When the case allows it and the operator has the review permission, assign the
case to yourself, request verification or submit a recorded event ID or
provider reference. A queued verification can remain under review while the
provider outcome is unverified. Refresh to see the result. Replacing a failed
refund leg requires the separate retry permission and confirmation.

An interrupted retry keeps its request key. After a revision conflict,
refresh the case before deciding again. Changing workspaces clears the
previous selection and any finance row still loading.

## Verification

Follow-up draft protection: the existing unsaved-changes guard now covers pending cases, policy edits, review notes and assignment changes. Refreshing a conflicted case preserves its explanation and requires choosing the outcome again. Selecting another case cannot silently discard a review. Twenty-one focused operations/translation checks pass after this refinement, and updated production/development builds pass.

Final focused API/component, scope and translation checks pass:26 tests across5 files, including15 operations checks. Coverage includes populated pagination, scope-free commands, cursor history, stale response races, explicit review choice, durable retry keys, duplicate submission prevention, source locking and deadline preservation/explicit removal. Final development and production builds pass. Browser verification created a synthetic concern with named vendor selection and append-only history, published an explicitly synthetic bilingual version1 policy and verified required-evidence metadata without private file access. English/Arabic screenshots were captured for all three contexts. Arabic390px mobile had no horizontal overflow; light/dark modes were checked with no console errors. The browser-discovered blank-search picker issue was fixed in both client and API and has a backend regression. Client-guide media integration remains pending. Broader seller-publication eligibility/rejection and carrier/order lifecycle integration remain separate active backend work; do not label the full roadmap complete.
