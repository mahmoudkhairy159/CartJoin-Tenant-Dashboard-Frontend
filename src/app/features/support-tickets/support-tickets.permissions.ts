import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/SupportTicket/config/tenant_acl.php` — **two** keys, not the
 * platform admin's three: `show` guards both `index` and `show`, `update`
 * guards the single write.
 *
 * There is deliberately no `export`, no `create` and no `destroy`. The admin
 * surface has an export key and a `GET /export` route; this guard has neither,
 * so no export control is rendered.
 */
export const SUPPORT_TICKET_PERMISSIONS = {
  show: 'support-tickets.show',
  /** Answering, re-prioritising and changing the status are one key. */
  update: 'support-tickets.update',
  reply: 'support-tickets.reply',
  assign: 'support-tickets.assign',
  transition: 'support-tickets.transition',
  escalate: 'support-tickets.escalate',
} as const satisfies Record<string, PermissionKey>;
