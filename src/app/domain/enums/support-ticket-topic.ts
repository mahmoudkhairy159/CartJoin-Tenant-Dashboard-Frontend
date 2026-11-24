// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SupportTicket/App/Enums/SupportTicketTopic.php  (backed by int)

export const SupportTicketTopic = {
  GENERAL: 1,
  ORDER: 2,
  PAYMENT: 3,
  RETURN: 4,
} as const;

export type SupportTicketTopic = (typeof SupportTicketTopic)[keyof typeof SupportTicketTopic];

export const SupportTicketTopicValues: readonly SupportTicketTopic[] = Object.values(SupportTicketTopic);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SupportTicketTopicLabels: Record<SupportTicketTopic, string> = {
  [SupportTicketTopic.GENERAL]: 'General',
  [SupportTicketTopic.ORDER]: 'Order',
  [SupportTicketTopic.PAYMENT]: 'Payment',
  [SupportTicketTopic.RETURN]: 'Return',
};

export function isSupportTicketTopic(value: unknown): value is SupportTicketTopic {
  return (SupportTicketTopicValues as readonly unknown[]).includes(value);
}
