// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 9389c3bb. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Cms/App/Enums/ContentBlockType.php  (backed by int)

export const ContentBlockType = {
  HTML: 1,
  TEXT: 2,
  MARKDOWN: 3,
  IMAGE_CTA: 4,
  PRODUCT_LIST: 5,
} as const;

export type ContentBlockType = (typeof ContentBlockType)[keyof typeof ContentBlockType];

export const ContentBlockTypeValues: readonly ContentBlockType[] = Object.values(ContentBlockType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ContentBlockTypeLabels: Record<ContentBlockType, string> = {
  [ContentBlockType.HTML]: 'Html',
  [ContentBlockType.TEXT]: 'Text',
  [ContentBlockType.MARKDOWN]: 'Markdown',
  [ContentBlockType.IMAGE_CTA]: 'Image and call to action',
  [ContentBlockType.PRODUCT_LIST]: 'Product list',
};

export function isContentBlockType(value: unknown): value is ContentBlockType {
  return (ContentBlockTypeValues as readonly unknown[]).includes(value);
}
