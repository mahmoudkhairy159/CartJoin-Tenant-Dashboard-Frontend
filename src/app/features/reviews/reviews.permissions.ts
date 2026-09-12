import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Review/config/tenant_acl.php` — six keys, applied per action in
 * `Tenant\ReviewController::__construct`.
 *
 * Three things worth stating:
 *
 * - **Questions have no keys of their own.** Reading them is `reviews.show`,
 *   publishing is `reviews.approve`, answering is `reviews.respond` — the
 *   review keys, reused. So a role that may approve reviews may also publish
 *   questions, whether or not that was intended.
 * - **Approve and reject are separate keys**, so a role can approve without
 *   being able to reject.
 * - ⚠️ **`reviews.export` is catalogued but unused.** No route on this guard
 *   references it, so it can be granted and grants nothing. Recorded in
 *   `tenant-dashboard-frontend-documentation/backend-patches/`; there is no
 *   export button here, because there is nothing to call.
 */
export const REVIEW_PERMISSIONS = {
  /** Reviews and questions, list and detail. */
  show: 'reviews.show',
  /** Approving a review **and** publishing a question. */
  approve: 'reviews.approve',
  reject: 'reviews.reject',
  /** Replying to a review **and** answering a question. */
  respond: 'reviews.respond',
  /** Reads and writes the one review setting — the same controller method. */
  settings: 'review_settings.manage',
} as const satisfies Record<string, PermissionKey>;
