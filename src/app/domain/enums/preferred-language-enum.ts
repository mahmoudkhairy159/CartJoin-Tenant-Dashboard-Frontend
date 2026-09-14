// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/User/App/Enums/PreferredLanguageEnum.php  (backed by int)

export const PreferredLanguageEnum = {
  English: 1,
  Arabic: 2,
  French: 3,
  German: 4,
  Spanish: 5,
  Italian: 6,
  Portuguese: 7,
  Russian: 8,
  Chinese: 9,
  Japanese: 10,
  Korean: 11,
  Turkish: 12,
  Dutch: 13,
  Polish: 14,
  Swedish: 15,
  Danish: 16,
  Finnish: 17,
  Norwegian: 18,
  Czech: 19,
  Hungarian: 20,
  Romanian: 21,
  Slovak: 22,
  Bulgarian: 23,
  Croatian: 24,
  Greek: 25,
  Hebrew: 26,
  Indonesian: 27,
  Malay: 28,
  Thai: 29,
  Vietnamese: 30,
  Ukrainian: 31,
  Persian: 32,
  Hindi: 33,
  Bengali: 34,
  Urdu: 35,
  Swahili: 36,
} as const;

export type PreferredLanguageEnum = (typeof PreferredLanguageEnum)[keyof typeof PreferredLanguageEnum];

export const PreferredLanguageEnumValues: readonly PreferredLanguageEnum[] = Object.values(PreferredLanguageEnum);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const PreferredLanguageEnumLabels: Record<PreferredLanguageEnum, string> = {
  [PreferredLanguageEnum.English]: 'English',
  [PreferredLanguageEnum.Arabic]: 'Arabic',
  [PreferredLanguageEnum.French]: 'French',
  [PreferredLanguageEnum.German]: 'German',
  [PreferredLanguageEnum.Spanish]: 'Spanish',
  [PreferredLanguageEnum.Italian]: 'Italian',
  [PreferredLanguageEnum.Portuguese]: 'Portuguese',
  [PreferredLanguageEnum.Russian]: 'Russian',
  [PreferredLanguageEnum.Chinese]: 'Chinese',
  [PreferredLanguageEnum.Japanese]: 'Japanese',
  [PreferredLanguageEnum.Korean]: 'Korean',
  [PreferredLanguageEnum.Turkish]: 'Turkish',
  [PreferredLanguageEnum.Dutch]: 'Dutch',
  [PreferredLanguageEnum.Polish]: 'Polish',
  [PreferredLanguageEnum.Swedish]: 'Swedish',
  [PreferredLanguageEnum.Danish]: 'Danish',
  [PreferredLanguageEnum.Finnish]: 'Finnish',
  [PreferredLanguageEnum.Norwegian]: 'Norwegian',
  [PreferredLanguageEnum.Czech]: 'Czech',
  [PreferredLanguageEnum.Hungarian]: 'Hungarian',
  [PreferredLanguageEnum.Romanian]: 'Romanian',
  [PreferredLanguageEnum.Slovak]: 'Slovak',
  [PreferredLanguageEnum.Bulgarian]: 'Bulgarian',
  [PreferredLanguageEnum.Croatian]: 'Croatian',
  [PreferredLanguageEnum.Greek]: 'Greek',
  [PreferredLanguageEnum.Hebrew]: 'Hebrew',
  [PreferredLanguageEnum.Indonesian]: 'Indonesian',
  [PreferredLanguageEnum.Malay]: 'Malay',
  [PreferredLanguageEnum.Thai]: 'Thai',
  [PreferredLanguageEnum.Vietnamese]: 'Vietnamese',
  [PreferredLanguageEnum.Ukrainian]: 'Ukrainian',
  [PreferredLanguageEnum.Persian]: 'Persian',
  [PreferredLanguageEnum.Hindi]: 'Hindi',
  [PreferredLanguageEnum.Bengali]: 'Bengali',
  [PreferredLanguageEnum.Urdu]: 'Urdu',
  [PreferredLanguageEnum.Swahili]: 'Swahili',
};

export function isPreferredLanguageEnum(value: unknown): value is PreferredLanguageEnum {
  return (PreferredLanguageEnumValues as readonly unknown[]).includes(value);
}
