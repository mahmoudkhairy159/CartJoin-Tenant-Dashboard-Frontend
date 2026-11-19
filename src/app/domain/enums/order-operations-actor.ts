// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit e9cac475. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Order/App/Enums/OrderOperationsActor.php  (backed by int)

export const OrderOperationsActor = {
  PLATFORM: 1,
  TENANT: 2,
  VENDOR: 3,
  CUSTOMER: 4,
  SYSTEM: 5,
  UNKNOWN: 6,
} as const;

export type OrderOperationsActor = (typeof OrderOperationsActor)[keyof typeof OrderOperationsActor];

export const OrderOperationsActorValues: readonly OrderOperationsActor[] = Object.values(OrderOperationsActor);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const OrderOperationsActorLabels: Record<OrderOperationsActor, string> = {
  [OrderOperationsActor.PLATFORM]: 'Platform',
  [OrderOperationsActor.TENANT]: 'Tenant',
  [OrderOperationsActor.VENDOR]: 'Vendor',
  [OrderOperationsActor.CUSTOMER]: 'Customer',
  [OrderOperationsActor.SYSTEM]: 'System',
  [OrderOperationsActor.UNKNOWN]: 'Unknown',
};

export function isOrderOperationsActor(value: unknown): value is OrderOperationsActor {
  return (OrderOperationsActorValues as readonly unknown[]).includes(value);
}
