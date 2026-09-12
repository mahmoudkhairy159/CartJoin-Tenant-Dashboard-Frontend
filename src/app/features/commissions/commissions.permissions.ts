import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Commission/config/tenant_acl.php` — only **three** keys for the
 * whole module, applied in the controller constructors.
 *
 * Two distinctions worth stating rather than rediscovering:
 *
 * - **`commission.manage` is both the rule editor and the capture trigger.**
 *   `CommissionRuleController` puts it on every action including reads, so a
 *   role with `commission.show` alone cannot even list the rules that decide
 *   the commissions it can see. Capturing an order's commissions shares the
 *   same key.
 * - **`commission.show` covers the list, the detail, the preview *and* the
 *   export.** There is no separate export key here, unlike settlements next
 *   door.
 */
export const COMMISSION_PERMISSIONS = {
  /** Commission rows, the preview tool and the export. */
  show: 'commission.show',
  /** Rule CRUD — reads included — and capture. */
  manage: 'commission.manage',
  /** Writing a manual adjustment. Reading them is `commission.show`. */
  adjust: 'commission.adjust',
} as const satisfies Record<string, PermissionKey>;
