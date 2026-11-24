// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SupportTicket/App/Enums/SupportTicketStatus.php  (backed by int)

export const SupportTicketStatus = {
  SUBMITTED: 1,
  REVIEWING: 2,
  RESOLVED: 3,
  REJECTED: 4,
  WAITING_ON_CUSTOMER: 5,
  CLOSED: 6,
} as const;

export type SupportTicketStatus = (typeof SupportTicketStatus)[keyof typeof SupportTicketStatus];

export const SupportTicketStatusValues: readonly SupportTicketStatus[] = Object.values(SupportTicketStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SupportTicketStatusLabels: Record<SupportTicketStatus, string> = {
  [SupportTicketStatus.SUBMITTED]: 'Submitted',
  [SupportTicketStatus.REVIEWING]: 'Reviewing',
  [SupportTicketStatus.RESOLVED]: 'Resolved',
  [SupportTicketStatus.REJECTED]: 'Rejected',
  [SupportTicketStatus.WAITING_ON_CUSTOMER]: 'Waiting On Customer',
  [SupportTicketStatus.CLOSED]: 'Closed',
};

export function isSupportTicketStatus(value: unknown): value is SupportTicketStatus {
  return (SupportTicketStatusValues as readonly unknown[]).includes(value);
}
