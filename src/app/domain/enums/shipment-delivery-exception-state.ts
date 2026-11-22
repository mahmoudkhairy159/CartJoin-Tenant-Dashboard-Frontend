// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/ShipmentDeliveryExceptionState.php  (backed by int)

export const ShipmentDeliveryExceptionState = {
  ATTEMPT_FAILED: 1,
  RETURNED_TO_SENDER: 2,
  CANCELLED: 3,
  TERMINATED: 4,
  LOST: 5,
  DAMAGED: 6,
  INVESTIGATING: 7,
  ACTION_REQUIRED: 8,
  ON_HOLD: 9,
  TRACKING_CONFLICT: 10,
} as const;

export type ShipmentDeliveryExceptionState = (typeof ShipmentDeliveryExceptionState)[keyof typeof ShipmentDeliveryExceptionState];

export const ShipmentDeliveryExceptionStateValues: readonly ShipmentDeliveryExceptionState[] = Object.values(ShipmentDeliveryExceptionState);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShipmentDeliveryExceptionStateLabels: Record<ShipmentDeliveryExceptionState, string> = {
  [ShipmentDeliveryExceptionState.ATTEMPT_FAILED]: 'Attempt Failed',
  [ShipmentDeliveryExceptionState.RETURNED_TO_SENDER]: 'Returned To Sender',
  [ShipmentDeliveryExceptionState.CANCELLED]: 'Cancelled',
  [ShipmentDeliveryExceptionState.TERMINATED]: 'Terminated',
  [ShipmentDeliveryExceptionState.LOST]: 'Lost',
  [ShipmentDeliveryExceptionState.DAMAGED]: 'Damaged',
  [ShipmentDeliveryExceptionState.INVESTIGATING]: 'Investigating',
  [ShipmentDeliveryExceptionState.ACTION_REQUIRED]: 'Action Required',
  [ShipmentDeliveryExceptionState.ON_HOLD]: 'On Hold',
  [ShipmentDeliveryExceptionState.TRACKING_CONFLICT]: 'Tracking Conflict',
};

export function isShipmentDeliveryExceptionState(value: unknown): value is ShipmentDeliveryExceptionState {
  return (ShipmentDeliveryExceptionStateValues as readonly unknown[]).includes(value);
}
