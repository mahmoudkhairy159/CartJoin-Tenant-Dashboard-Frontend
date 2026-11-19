// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 6d889fab. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/PackingManifestAction.php  (backed by int)

export const PackingManifestAction = {
  SAVED: 1,
  SEALED: 2,
  REOPENED: 3,
  PARCEL_VOIDED: 4,
} as const;

export type PackingManifestAction = (typeof PackingManifestAction)[keyof typeof PackingManifestAction];

export const PackingManifestActionValues: readonly PackingManifestAction[] = Object.values(PackingManifestAction);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PackingManifestActionLabels: Record<PackingManifestAction, string> = {
  [PackingManifestAction.SAVED]: 'Saved',
  [PackingManifestAction.SEALED]: 'Sealed',
  [PackingManifestAction.REOPENED]: 'Reopened',
  [PackingManifestAction.PARCEL_VOIDED]: 'Parcel Voided',
};

export function isPackingManifestAction(value: unknown): value is PackingManifestAction {
  return (PackingManifestActionValues as readonly unknown[]).includes(value);
}
