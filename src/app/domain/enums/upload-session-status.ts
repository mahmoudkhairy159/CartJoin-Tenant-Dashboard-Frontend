// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit cfb14ceb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/UploadSessionStatus.php  (backed by int)

export const UploadSessionStatus = {
  OPEN: 1,
  COMMITTED: 2,
  ROLLED_BACK: 3,
  EXPIRED: 4,
} as const;

export type UploadSessionStatus = (typeof UploadSessionStatus)[keyof typeof UploadSessionStatus];

export const UploadSessionStatusValues: readonly UploadSessionStatus[] = Object.values(UploadSessionStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const UploadSessionStatusLabels: Record<UploadSessionStatus, string> = {
  [UploadSessionStatus.OPEN]: 'Open',
  [UploadSessionStatus.COMMITTED]: 'Committed',
  [UploadSessionStatus.ROLLED_BACK]: 'Rolled Back',
  [UploadSessionStatus.EXPIRED]: 'Expired',
};

export function isUploadSessionStatus(value: unknown): value is UploadSessionStatus {
  return (UploadSessionStatusValues as readonly unknown[]).includes(value);
}
