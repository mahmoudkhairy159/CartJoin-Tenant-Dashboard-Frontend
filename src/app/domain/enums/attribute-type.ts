// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Product/App/Enums/AttributeType.php  (backed by int)

export const AttributeType = {
  SELECT: 1,
  TEXT: 2,
  COLOR: 3,
  BOOLEAN: 4,
} as const;

export type AttributeType = (typeof AttributeType)[keyof typeof AttributeType];

export const AttributeTypeValues: readonly AttributeType[] = Object.values(AttributeType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const AttributeTypeLabels: Record<AttributeType, string> = {
  [AttributeType.SELECT]: 'Select',
  [AttributeType.TEXT]: 'Text',
  [AttributeType.COLOR]: 'Color',
  [AttributeType.BOOLEAN]: 'Boolean',
};

export function isAttributeType(value: unknown): value is AttributeType {
  return (AttributeTypeValues as readonly unknown[]).includes(value);
}
