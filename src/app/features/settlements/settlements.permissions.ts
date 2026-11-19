import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/SettlementPayout/config/tenant_acl.php` — ten keys in three groups,
 * applied in the controller constructors.
 *
 * Three distinctions worth stating rather than rediscovering:
 *
 * - **Every settlement verb has its own key.** Approving, disputing, resolving
 *   a dispute, adjusting and exporting are five separate grants on top of
 *   `settlements.show`, so a role can review statements without being able to
 *   act on any of them.
 * - **`payouts.retry` is separate from `payouts.update`.** Retrying a failed
 *   transfer is the one payout move a role can hold alone — every other
 *   transition shares `payouts.update`.
 * - **Settlement settings are a two-key pair**, and `show` covers both the
 *   list and the per-vendor read.
 */
export const SETTLEMENT_PERMISSIONS = {
  show: 'settlements.show',
  /** Generating a statement, not creating one by hand — there is no create. */
  create: 'settlements.create',
  approve: 'settlements.approve',
  dispute: 'settlements.dispute',
  resolveDispute: 'settlements.resolve-dispute',
  adjust: 'settlements.adjust',
  export: 'settlements.export',
} as const satisfies Record<string, PermissionKey>;

export const PAYOUT_PERMISSIONS = {
  show: 'payouts.show',
  /** Process, record paid, fail, hold, release and cancel. */
  update: 'payouts.update',
  /** Retry alone — the only move out of FAILED. */
  retry: 'payouts.retry',
} as const satisfies Record<string, PermissionKey>;

export const SETTLEMENT_SETTING_PERMISSIONS = {
  show: 'settlement-settings.show',
  update: 'settlement-settings.update',
} as const satisfies Record<string, PermissionKey>;

export const SETTLEMENT_EXCEPTION_PERMISSIONS = {
  show: 'settlement-exceptions.show',
  review: 'settlement-exceptions.review',
} as const satisfies Record<string, PermissionKey>;
