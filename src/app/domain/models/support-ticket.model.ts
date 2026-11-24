import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';

/**
 * Support tickets — `Modules/SupportTicket`, index + show + update only.
 *
 * Tickets are **raised elsewhere**: a customer files one through the `user-api`
 * guard. This surface reads the store's own queue and answers it. There is no
 * create and no delete route, and — unlike the platform admin surface — **no
 * export**: `Modules/SupportTicket/config/tenant_acl.php` declares only
 * `support-tickets.show` and `support-tickets.update`.
 *
 * ⚠️ **A ticket's conversation cannot be read here.** `showWith()` eager-loads
 * `messages` and `attachments`, but the tenant `SupportTicketResource`
 * serialises neither — so the only text this surface can show is the original
 * `description`, the single `response` field, and one `image_url`.
 *
 * ⚠️ **The write answers a message, not the ticket.** `handleUpdate` returns
 * `messageResponse(...)`, and `reviewed_by`/`reviewed_at` are stamped
 * server-side — invisible until the caller refetches.
 */

/**
 * The creator, as this guard serialises it: an id and a `class_basename`,
 * never a full customer record. The platform admin resource can emit a whole
 * `UserResource` here; this one cannot, so a customer's name is not available.
 */
export interface SupportTicketCreator {
  id: number | null;
  /** A bare class name (`User`, `TenantAdmin`) — never a namespace. */
  type: string | null;
}

/** The tenant admin who last moderated the ticket, when one has. */
export interface SupportTicketReviewer {
  id: number | null;
  name?: string | null;
  type?: string | null;
}

export interface SupportTicketAttachment {
  id: number;
  file_name: string;
  visibility: number;
}

export interface SupportTicketMessage {
  id: number;
  body: string;
  visibility: number;
  author?: { type: string; id: number; name?: string | null } | null;
  created_at: string | null;
  attachments?: SupportTicketAttachment[];
}

export interface SupportTicketHistoryEntry {
  id: number;
  type: string;
  type_code: number;
  details?: { from?: number; to?: number; reason?: string | null } | null;
  actor?: { type: string; id: number; name?: string | null } | null;
  created_at: string | null;
}

export interface SupportTicket {
  unread?: boolean;
  latest_message_id?: number | null;
  id: number;
  subject: string | null;
  description: string | null;
  /** One attachment, resolved to a URL. There is no upload route here. */
  image_url: string | null;
  status: SupportTicketStatus | null;
  status_label: string | null;
  priority: SupportTicketPriority | null;
  priority_label: string | null;
  /** The store's single written answer. It can be overwritten, never cleared. */
  response: string | null;
  /** Present only when the creator relation loaded. */
  creator?: SupportTicketCreator | null;
  /** Present only when the reviewedBy relation loaded. */
  reviewed_by?: SupportTicketReviewer | null;
  reviewed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  version?: number;
  order_id?: number | null;
  topic?: SupportTicketTopic;
  parent_ticket_id?: number | null;
  first_response_due_at?: string | null;
  first_responded_at?: string | null;
  resolution_due_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
  escalated_at?: string | null;
  sla_overdue?: boolean;
  allowed_statuses?: SupportTicketStatus[];
  messages?: SupportTicketMessage[];
  attachments?: SupportTicketAttachment[];
  history?: SupportTicketHistoryEntry[];
  assigned?: { id: number | null; type: string | null; name?: string | null } | null;
}

/**
 * `UpdateSupportTicketRequest` — **three keys, all `sometimes`**.
 *
 * Narrower than the platform admin's six: this guard accepts no `subject`
 * (a store cannot rewrite the customer's wording) and no assignee pair
 * (`assigned_id`/`assigned_type` are admin-only), so neither is modelled.
 *
 * Every rule is `sometimes`, not `nullable`: an omitted key leaves the field
 * alone and **nothing here can be cleared once set**.
 */
export interface SupportTicketUpdatePayload {
  response?: string;
  status?: SupportTicketStatus;
  priority?: SupportTicketPriority;
}

/** What the inline moderation form holds. */
export interface SupportTicketModerationValue {
  response: string;
  status: SupportTicketStatus | null;
  priority: SupportTicketPriority | null;
}

export const SUPPORT_TICKET_RESPONSE_MAX_LENGTH = 5000;

/**
 * The smallest honest payload for the form's current value.
 *
 * A blank `response` is omitted rather than sent as `''`: the rule is
 * `sometimes|string`, so an empty string is a *value*, not a clear — and
 * sending one would stamp `reviewed_by`/`reviewed_at` for no reason.
 */
export function toSupportTicketUpdatePayload(
  value: SupportTicketModerationValue,
): SupportTicketUpdatePayload {
  const payload: SupportTicketUpdatePayload = {};

  const response = value.response.trim();
  if (response) {
    payload.response = response;
  }

  if (value.status !== null) {
    payload.status = value.status;
  }

  if (value.priority !== null) {
    payload.priority = value.priority;
  }

  return payload;
}

/** True when the payload would change nothing, so the request is not worth sending. */
export function isEmptySupportTicketUpdate(payload: SupportTicketUpdatePayload): boolean {
  return Object.keys(payload).length === 0;
}
