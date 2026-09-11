/**
 * Lifecycle of a single-record screen — a detail view or a form in edit mode.
 *
 * `not-found` is a first-class state rather than a flavour of `error` because
 * the platform returns 404 for both "unknown id" and "out of scope" (CLAUDE.md
 * hard rule 3), and neither may sign the operator out.
 *
 * Distinct from `ListStatus` in `list-page.ts`, which has no `not-found`: an
 * empty list is a result, not a missing record.
 */
export type PageStatus = 'loading' | 'ready' | 'error' | 'not-found';
