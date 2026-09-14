// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Cms/App/Enums/CmsPageStatus.php  (backed by int)

export const CmsPageStatus = {
  DRAFT: 1,
  PUBLISHED: 2,
  ARCHIVED: 3,
} as const;

export type CmsPageStatus = (typeof CmsPageStatus)[keyof typeof CmsPageStatus];

export const CmsPageStatusValues: readonly CmsPageStatus[] = Object.values(CmsPageStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const CmsPageStatusLabels: Record<CmsPageStatus, string> = {
  [CmsPageStatus.DRAFT]: 'Draft',
  [CmsPageStatus.PUBLISHED]: 'Published',
  [CmsPageStatus.ARCHIVED]: 'Archived',
};

export function isCmsPageStatus(value: unknown): value is CmsPageStatus {
  return (CmsPageStatusValues as readonly unknown[]).includes(value);
}
