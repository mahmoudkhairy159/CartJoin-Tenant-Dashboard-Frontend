// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SupportTicket/App/Enums/SupportTicketActivityType.php  (backed by int)

export const SupportTicketActivityType = {
  CREATED: 1,
  PUBLIC_REPLY: 2,
  INTERNAL_NOTE: 3,
  STATUS_CHANGED: 4,
  ASSIGNED: 5,
  PRIORITY_CHANGED: 6,
  ESCALATED: 7,
  ROUTED: 8,
  SLA_BREACHED: 9,
  SUBJECT_CHANGED: 10,
  FOLLOWED_UP: 11,
} as const;

export type SupportTicketActivityType = (typeof SupportTicketActivityType)[keyof typeof SupportTicketActivityType];

export const SupportTicketActivityTypeValues: readonly SupportTicketActivityType[] = Object.values(SupportTicketActivityType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SupportTicketActivityTypeLabels: Record<SupportTicketActivityType, string> = {
  [SupportTicketActivityType.CREATED]: 'Created',
  [SupportTicketActivityType.PUBLIC_REPLY]: 'Public Reply',
  [SupportTicketActivityType.INTERNAL_NOTE]: 'Internal Note',
  [SupportTicketActivityType.STATUS_CHANGED]: 'Status Changed',
  [SupportTicketActivityType.ASSIGNED]: 'Assigned',
  [SupportTicketActivityType.PRIORITY_CHANGED]: 'Priority Changed',
  [SupportTicketActivityType.ESCALATED]: 'Escalated',
  [SupportTicketActivityType.ROUTED]: 'Routed',
  [SupportTicketActivityType.SLA_BREACHED]: 'Sla Breached',
  [SupportTicketActivityType.SUBJECT_CHANGED]: 'Subject Changed',
  [SupportTicketActivityType.FOLLOWED_UP]: 'Followed Up',
};

export function isSupportTicketActivityType(value: unknown): value is SupportTicketActivityType {
  return (SupportTicketActivityTypeValues as readonly unknown[]).includes(value);
}
