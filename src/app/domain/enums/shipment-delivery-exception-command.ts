// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/ShipmentDeliveryExceptionCommand.php  (backed by int)

export const ShipmentDeliveryExceptionCommand = {
  RECORD_RETRY: 1,
  ASSIGN_REVIEW: 2,
  RESOLVE_REVIEW: 3,
} as const;

export type ShipmentDeliveryExceptionCommand = (typeof ShipmentDeliveryExceptionCommand)[keyof typeof ShipmentDeliveryExceptionCommand];

export const ShipmentDeliveryExceptionCommandValues: readonly ShipmentDeliveryExceptionCommand[] = Object.values(ShipmentDeliveryExceptionCommand);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShipmentDeliveryExceptionCommandLabels: Record<ShipmentDeliveryExceptionCommand, string> = {
  [ShipmentDeliveryExceptionCommand.RECORD_RETRY]: 'Record Retry',
  [ShipmentDeliveryExceptionCommand.ASSIGN_REVIEW]: 'Assign Review',
  [ShipmentDeliveryExceptionCommand.RESOLVE_REVIEW]: 'Resolve Review',
};

export function isShipmentDeliveryExceptionCommand(value: unknown): value is ShipmentDeliveryExceptionCommand {
  return (ShipmentDeliveryExceptionCommandValues as readonly unknown[]).includes(value);
}
