// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit c07fdab1. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Shipping/App/Enums/PackingManifestState.php  (backed by int)

export const PackingManifestState = {
  DRAFT: 1,
  SEALED: 2,
} as const;

export type PackingManifestState = (typeof PackingManifestState)[keyof typeof PackingManifestState];

export const PackingManifestStateValues: readonly PackingManifestState[] = Object.values(PackingManifestState);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PackingManifestStateLabels: Record<PackingManifestState, string> = {
  [PackingManifestState.DRAFT]: 'Draft',
  [PackingManifestState.SEALED]: 'Sealed',
};

export function isPackingManifestState(value: unknown): value is PackingManifestState {
  return (PackingManifestStateValues as readonly unknown[]).includes(value);
}
