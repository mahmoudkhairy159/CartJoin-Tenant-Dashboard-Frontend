import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/OrderReturn/config/tenant_acl.php` — eight keys, one per step.
 *
 * The store's handling of a return is split finely on purpose: approving,
 * receiving the goods, restocking and refunding are four separate grants, so a
 * warehouse role can record what arrived without being able to authorise the
 * money going back.
 *
 * Two of the keys are snake-cased where the rest are not:
 * **`returns.mark_received`** and **`return_policy.manage`**. Permission keys
 * are opaque; these are the spellings the backend ships.
 *
 * ⚠️ **`return_policy.manage` gates a read.** `GET /return-policy` is the only
 * policy route — there is no PUT — so despite the name, holding this key lets
 * an operator see the return window, not change it.
 */
export const RETURN_PERMISSIONS = {
  show: 'returns.show',
  update: 'returns.update',
  approve: 'returns.approve',
  reject: 'returns.reject',
  cancel: 'returns.cancel',
  markReceived: 'returns.mark_received',
  restock: 'returns.restock',
  refund: 'returns.refund',
  exchange: 'returns.exchange',
  policy: 'return_policy.manage',
} as const satisfies Record<string, PermissionKey>;
