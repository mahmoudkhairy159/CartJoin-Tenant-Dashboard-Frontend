// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/OrderQuantityReductionStatus.php  (backed by int)

export const OrderQuantityReductionStatus = {
  PENDING: 1,
  SETTLED: 2,
  ATTENTION: 3,
  ABANDONED: 4,
} as const;

export type OrderQuantityReductionStatus = (typeof OrderQuantityReductionStatus)[keyof typeof OrderQuantityReductionStatus];

export const OrderQuantityReductionStatusValues: readonly OrderQuantityReductionStatus[] = Object.values(OrderQuantityReductionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderQuantityReductionStatusLabels: Record<OrderQuantityReductionStatus, string> = {
  [OrderQuantityReductionStatus.PENDING]: 'Pending',
  [OrderQuantityReductionStatus.SETTLED]: 'Settled',
  [OrderQuantityReductionStatus.ATTENTION]: 'Attention',
  [OrderQuantityReductionStatus.ABANDONED]: 'Abandoned',
};

export function isOrderQuantityReductionStatus(value: unknown): value is OrderQuantityReductionStatus {
  return (OrderQuantityReductionStatusValues as readonly unknown[]).includes(value);
}
