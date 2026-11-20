import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Wallet/config/tenant_acl.php` — twelve keys in four groups, applied
 * **in the route file** like loyalty next door rather than in the controller
 * constructors.
 *
 * Four distinctions worth stating rather than rediscovering:
 *
 * - **The ledger has its own key.** `accounts.show` opens the account; reading
 *   its entries needs `ledger.show` as well, so the ledger tab can be missing
 *   from a screen the operator is otherwise allowed to see.
 * - **Approve and reject are separate keys**, unlike loyalty where one key
 *   covers both decisions. A role can approve without being able to reject.
 * - **`adjustments.approve` also gates the queue itself.** `GET
 *   /wallet/adjustments` is behind the approve key, not the request key — so
 *   unlike loyalty, a role that may *raise* an adjustment cannot necessarily
 *   see the list of them.
 * - **Freeze, unfreeze and close are three keys**, and `close` covers both
 *   `begin-closing` and `close`.
 */
export const WALLET_PERMISSIONS = {
  accountsShow: 'wallet.accounts.show',
  /** Required *in addition to* `accounts.show` to read an account's entries. */
  ledgerShow: 'wallet.ledger.show',

  adjustmentsRequest: 'wallet.adjustments.request',
  /** The checker half — **and** the gate on the adjustment queue. */
  adjustmentsApprove: 'wallet.adjustments.approve',
  adjustmentsReject: 'wallet.adjustments.reject',

  accountsFreeze: 'wallet.accounts.freeze',
  accountsUnfreeze: 'wallet.accounts.unfreeze',
  /** Covers `begin-closing` and `close`. */
  accountsClose: 'wallet.accounts.close',

  cashbackManage: 'wallet.cashback.manage',
  liabilityShow: 'wallet.liability.show',
  reconciliationShow: 'wallet.reconciliation.show',
  reconciliationResolve: 'wallet.reconciliation.resolve',
  /** Queueing, polling **and** the download route all share this one key. */
  exportsCreate: 'wallet.exports.create',
} as const satisfies Record<string, PermissionKey>;
