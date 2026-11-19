// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Storefront/App/Enums/ShoppingMeasurementActor.php  (backed by int)

export const ShoppingMeasurementActor = {
  ANONYMOUS: 1,
  GUEST: 2,
  AUTHENTICATED: 3,
} as const;

export type ShoppingMeasurementActor = (typeof ShoppingMeasurementActor)[keyof typeof ShoppingMeasurementActor];

export const ShoppingMeasurementActorValues: readonly ShoppingMeasurementActor[] = Object.values(ShoppingMeasurementActor);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShoppingMeasurementActorLabels: Record<ShoppingMeasurementActor, string> = {
  [ShoppingMeasurementActor.ANONYMOUS]: 'Anonymous',
  [ShoppingMeasurementActor.GUEST]: 'Guest',
  [ShoppingMeasurementActor.AUTHENTICATED]: 'Authenticated',
};

export function isShoppingMeasurementActor(value: unknown): value is ShoppingMeasurementActor {
  return (ShoppingMeasurementActorValues as readonly unknown[]).includes(value);
}
