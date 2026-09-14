// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Payment/App/Enums/GatewayKind.php  (backed by string)

export const GatewayKind = {
  ONLINE: 'online',
  MANUAL: 'manual',
} as const;

export type GatewayKind = (typeof GatewayKind)[keyof typeof GatewayKind];

export const GatewayKindValues: readonly GatewayKind[] = Object.values(GatewayKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const GatewayKindLabels: Record<GatewayKind, string> = {
  [GatewayKind.ONLINE]: 'Online',
  [GatewayKind.MANUAL]: 'Manual',
};

export function isGatewayKind(value: unknown): value is GatewayKind {
  return (GatewayKindValues as readonly unknown[]).includes(value);
}
