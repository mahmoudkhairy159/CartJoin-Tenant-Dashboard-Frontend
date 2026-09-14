// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/ConfigValueType.php  (backed by string)

export const ConfigValueType = {
  STRING: 'string',
  BOOLEAN: 'boolean',
  NUMBER: 'number',
  FILE: 'file',
} as const;

export type ConfigValueType = (typeof ConfigValueType)[keyof typeof ConfigValueType];

export const ConfigValueTypeValues: readonly ConfigValueType[] = Object.values(ConfigValueType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ConfigValueTypeLabels: Record<ConfigValueType, string> = {
  [ConfigValueType.STRING]: 'String',
  [ConfigValueType.BOOLEAN]: 'Boolean',
  [ConfigValueType.NUMBER]: 'Number',
  [ConfigValueType.FILE]: 'File',
};

export function isConfigValueType(value: unknown): value is ConfigValueType {
  return (ConfigValueTypeValues as readonly unknown[]).includes(value);
}
