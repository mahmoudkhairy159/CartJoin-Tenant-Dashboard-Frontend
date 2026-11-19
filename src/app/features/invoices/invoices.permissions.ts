import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Invoice/config/tenant_acl.php` — six keys across three resources.
 *
 * ⚠️ **`invoices.issue` gates nothing.** It is catalogued and can be granted to
 * a role, but no tenant route declares it: issuing happens as a consequence of
 * checkout, not as an action the store takes. It is deliberately absent from
 * the map below, because a key no screen can use is a key that should not
 * appear in code as though it does. The role editor still offers it, since the
 * catalogue is the backend's to define.
 *
 * `invoices.show` covers the PDF download as well as reading, which is the
 * opposite of how payments treat their proof file.
 */
export const INVOICE_PERMISSIONS = {
  /** Index, show, **and** the PDF download. */
  show: 'invoices.show',
  cancel: 'invoices.cancel',
  export: 'invoices.export',
} as const satisfies Record<string, PermissionKey>;

/** Read-only: a credit note is raised by the refund flow, never from here. */
export const CREDIT_NOTE_PERMISSIONS = {
  show: 'credit-notes.show',
} as const satisfies Record<string, PermissionKey>;

export const INVOICE_SEQUENCE_PERMISSIONS = {
  show: 'invoice-sequences.show',
} as const satisfies Record<string, PermissionKey>;

/**
 * One key for both halves. Unlike the return policy — whose `manage` key gates
 * a read with no write behind it — this one really does manage something.
 */
export const INVOICE_SETTINGS_PERMISSIONS = {
  manage: 'invoice-settings.manage',
} as const satisfies Record<string, PermissionKey>;
