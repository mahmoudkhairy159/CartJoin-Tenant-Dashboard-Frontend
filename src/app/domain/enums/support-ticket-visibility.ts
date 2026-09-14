// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/SupportTicket/App/Enums/SupportTicketVisibility.php  (backed by int)

export const SupportTicketVisibility = {
  PUBLIC: 1,
  INTERNAL: 2,
} as const;

export type SupportTicketVisibility = (typeof SupportTicketVisibility)[keyof typeof SupportTicketVisibility];

export const SupportTicketVisibilityValues: readonly SupportTicketVisibility[] = Object.values(SupportTicketVisibility);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SupportTicketVisibilityLabels: Record<SupportTicketVisibility, string> = {
  [SupportTicketVisibility.PUBLIC]: 'Public',
  [SupportTicketVisibility.INTERNAL]: 'Internal',
};

export function isSupportTicketVisibility(value: unknown): value is SupportTicketVisibility {
  return (SupportTicketVisibilityValues as readonly unknown[]).includes(value);
}
