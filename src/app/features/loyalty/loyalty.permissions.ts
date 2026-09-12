import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Loyalty/config/tenant_acl.php` — thirteen keys, the most of any
 * module on this surface, applied **in the route file** rather than in the
 * controller constructors.
 *
 * Four distinctions are worth stating rather than rediscovering:
 *
 * - **`manage` and `activate` are separate program grants.** Editing the
 *   program's settings or drafting a new rule version is `program.manage`;
 *   taking a version live, pausing, resuming, winding down or deactivating is
 *   `program.activate`. A role can author rules without being able to publish
 *   them.
 * - **`accounts.adjust` gates both submitting an adjustment and reading the
 *   queue.** There is no separate "view adjustments" key, so anyone who may
 *   propose one may see them all.
 * - **`approve-large-adjustment` is the checker half of maker-checker** and
 *   gates approve *and* reject. A role holding it still cannot approve its own
 *   request — the service refuses that regardless of permissions.
 * - **Four report keys, not one.** Liability and aging share
 *   `liability.view`; engagement is `reports.view`; reconciliation is
 *   `reconcile`; exporting is `export`. A role can read the money view without
 *   being able to run reconciliation, which writes.
 */
export const LOYALTY_PERMISSIONS = {
  programShow: 'loyalty.program.show',
  /** Program settings and drafting a rule version. */
  programManage: 'loyalty.program.manage',
  /** Activate a version, pause, resume, wind down, deactivate. */
  programActivate: 'loyalty.program.activate',

  tiersShow: 'loyalty.tiers.show',
  tiersManage: 'loyalty.tiers.manage',

  accountsView: 'loyalty.accounts.view',
  accountsManageStatus: 'loyalty.accounts.manage-status',
  /** Submitting an adjustment **and** reading the adjustment queue. */
  accountsAdjust: 'loyalty.accounts.adjust',
  /** The checker half: approve and reject. */
  accountsApprove: 'loyalty.accounts.approve-large-adjustment',

  /** Liability **and** the aging report. */
  liabilityView: 'loyalty.liability.view',
  reportsView: 'loyalty.reports.view',
  /** Reconciliation, which writes as well as reads. */
  reconcile: 'loyalty.reconcile',
  export: 'loyalty.export',
} as const satisfies Record<string, PermissionKey>;
