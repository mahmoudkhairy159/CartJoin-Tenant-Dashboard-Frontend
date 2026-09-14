// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Settings/App/Enums/SettingSection.php  (backed by string)

export const SettingSection = {
  TENANT_DEFAULTS: 'tenant_defaults',
  PAYMENTS: 'payments',
  LIMITS: 'limits',
} as const;

export type SettingSection = (typeof SettingSection)[keyof typeof SettingSection];

export const SettingSectionValues: readonly SettingSection[] = Object.values(SettingSection);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const SettingSectionLabels: Record<SettingSection, string> = {
  [SettingSection.TENANT_DEFAULTS]: 'Tenant Defaults',
  [SettingSection.PAYMENTS]: 'Payments',
  [SettingSection.LIMITS]: 'Limits',
};

export function isSettingSection(value: unknown): value is SettingSection {
  return (SettingSectionValues as readonly unknown[]).includes(value);
}
