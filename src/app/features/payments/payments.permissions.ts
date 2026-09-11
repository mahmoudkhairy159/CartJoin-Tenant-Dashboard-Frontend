import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Payment/config/tenant_acl.php` and
 * `Modules/Refund/config/tenant_acl.php`.
 *
 * Three things worth stating rather than rediscovering:
 *
 * - **`payments.capture.confirm` has three segments**, where almost every other
 *   key on this surface has two. Permission keys are opaque and are never
 *   parsed; this is the clearest evidence of why.
 * - **That same key gates viewing the proof**, not just approving. Seeing the
 *   bank-transfer receipt and acting on it are one grant, so `payments.show`
 *   alone shows a payment without its evidence.
 * - **Refunds split settle and withdraw into separate keys**, so a role can
 *   confirm money that moved without being able to abandon a refund that did
 *   not.
 */
export const PAYMENT_PERMISSIONS = {
  show: 'payments.show',
  /** Approve, reject, **and** view the proof file. */
  confirmCapture: 'payments.capture.confirm',
} as const satisfies Record<string, PermissionKey>;

export const PAYMENT_GATEWAY_PERMISSIONS = {
  show: 'payment-gateways.show',
  create: 'payment-gateways.create',
  update: 'payment-gateways.update',
  destroy: 'payment-gateways.destroy',
} as const satisfies Record<string, PermissionKey>;

/**
 * `refunds.show` also gates the **preview**, so a role that can look at refunds
 * can see what one would cost without being able to issue it.
 */
export const REFUND_PERMISSIONS = {
  show: 'refunds.show',
  create: 'refunds.create',
  settle: 'refunds.settle',
  withdraw: 'refunds.withdraw',
} as const satisfies Record<string, PermissionKey>;
