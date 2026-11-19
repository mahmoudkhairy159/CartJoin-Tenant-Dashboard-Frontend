// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SupportTicket/App/Enums/SupportTicketPriority.php  (backed by int)

export const SupportTicketPriority = {
  LOW: 1,
  NORMAL: 2,
  HIGH: 3,
  URGENT: 4,
} as const;

export type SupportTicketPriority = (typeof SupportTicketPriority)[keyof typeof SupportTicketPriority];

export const SupportTicketPriorityValues: readonly SupportTicketPriority[] = Object.values(SupportTicketPriority);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SupportTicketPriorityLabels: Record<SupportTicketPriority, string> = {
  [SupportTicketPriority.LOW]: 'Low',
  [SupportTicketPriority.NORMAL]: 'Normal',
  [SupportTicketPriority.HIGH]: 'High',
  [SupportTicketPriority.URGENT]: 'Urgent',
};

export function isSupportTicketPriority(value: unknown): value is SupportTicketPriority {
  return (SupportTicketPriorityValues as readonly unknown[]).includes(value);
}
