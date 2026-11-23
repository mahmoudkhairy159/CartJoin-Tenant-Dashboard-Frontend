// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 65e49689. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Tenant/App/Enums/MerchantLifecycleEventKind.php  (backed by int)

export const MerchantLifecycleEventKind = {
  CREATED: 1,
  OWNER_ACCESS: 2,
  PROVISIONED: 3,
  ACTIVE_CHANGED: 4,
  MODE_CHANGED: 5,
} as const;

export type MerchantLifecycleEventKind = (typeof MerchantLifecycleEventKind)[keyof typeof MerchantLifecycleEventKind];

export const MerchantLifecycleEventKindValues: readonly MerchantLifecycleEventKind[] = Object.values(MerchantLifecycleEventKind);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const MerchantLifecycleEventKindLabels: Record<MerchantLifecycleEventKind, string> = {
  [MerchantLifecycleEventKind.CREATED]: 'Created',
  [MerchantLifecycleEventKind.OWNER_ACCESS]: 'Owner Access',
  [MerchantLifecycleEventKind.PROVISIONED]: 'Provisioned',
  [MerchantLifecycleEventKind.ACTIVE_CHANGED]: 'Active Changed',
  [MerchantLifecycleEventKind.MODE_CHANGED]: 'Mode Changed',
};

export function isMerchantLifecycleEventKind(value: unknown): value is MerchantLifecycleEventKind {
  return (MerchantLifecycleEventKindValues as readonly unknown[]).includes(value);
}
