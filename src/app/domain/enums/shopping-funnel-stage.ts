// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit f8946a00. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Storefront/App/Enums/ShoppingFunnelStage.php  (backed by int)

export const ShoppingFunnelStage = {
  PRODUCT_VIEWED: 1,
  ITEM_ADDED: 2,
  CHECKOUT_SUBMITTED: 3,
  PURCHASE_PLACED: 4,
} as const;

export type ShoppingFunnelStage = (typeof ShoppingFunnelStage)[keyof typeof ShoppingFunnelStage];

export const ShoppingFunnelStageValues: readonly ShoppingFunnelStage[] = Object.values(ShoppingFunnelStage);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ShoppingFunnelStageLabels: Record<ShoppingFunnelStage, string> = {
  [ShoppingFunnelStage.PRODUCT_VIEWED]: 'Product Viewed',
  [ShoppingFunnelStage.ITEM_ADDED]: 'Item Added',
  [ShoppingFunnelStage.CHECKOUT_SUBMITTED]: 'Checkout Submitted',
  [ShoppingFunnelStage.PURCHASE_PLACED]: 'Purchase Placed',
};

export function isShoppingFunnelStage(value: unknown): value is ShoppingFunnelStage {
  return (ShoppingFunnelStageValues as readonly unknown[]).includes(value);
}
