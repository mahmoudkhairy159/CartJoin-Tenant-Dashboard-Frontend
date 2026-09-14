// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit eb04d897. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/BaseModule/App/Enums/LocaleEnum.php  (backed by string)

export const LocaleEnum = {
  English: 'en',
  Arabic: 'ar',
  French: 'fr',
  German: 'de',
  Spanish: 'es',
  Italian: 'it',
  Portuguese: 'pt',
  Russian: 'ru',
  Chinese: 'zh',
  Japanese: 'ja',
  Korean: 'ko',
  Turkish: 'tr',
  Dutch: 'nl',
  Polish: 'pl',
  Swedish: 'sv',
  Danish: 'da',
  Finnish: 'fi',
  Norwegian: 'no',
  Czech: 'cs',
  Hungarian: 'hu',
  Romanian: 'ro',
  Slovak: 'sk',
  Bulgarian: 'bg',
  Croatian: 'hr',
  Greek: 'el',
  Hebrew: 'he',
  Indonesian: 'id',
  Malay: 'ms',
  Thai: 'th',
  Vietnamese: 'vi',
  Ukrainian: 'uk',
  Persian: 'fa',
  Hindi: 'hi',
  Bengali: 'bn',
  Urdu: 'ur',
  Swahili: 'sw',
} as const;

export type LocaleEnum = (typeof LocaleEnum)[keyof typeof LocaleEnum];

export const LocaleEnumValues: readonly LocaleEnum[] = Object.values(LocaleEnum);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const LocaleEnumLabels: Record<LocaleEnum, string> = {
  [LocaleEnum.English]: 'English',
  [LocaleEnum.Arabic]: 'Arabic',
  [LocaleEnum.French]: 'French',
  [LocaleEnum.German]: 'German',
  [LocaleEnum.Spanish]: 'Spanish',
  [LocaleEnum.Italian]: 'Italian',
  [LocaleEnum.Portuguese]: 'Portuguese',
  [LocaleEnum.Russian]: 'Russian',
  [LocaleEnum.Chinese]: 'Chinese',
  [LocaleEnum.Japanese]: 'Japanese',
  [LocaleEnum.Korean]: 'Korean',
  [LocaleEnum.Turkish]: 'Turkish',
  [LocaleEnum.Dutch]: 'Dutch',
  [LocaleEnum.Polish]: 'Polish',
  [LocaleEnum.Swedish]: 'Swedish',
  [LocaleEnum.Danish]: 'Danish',
  [LocaleEnum.Finnish]: 'Finnish',
  [LocaleEnum.Norwegian]: 'Norwegian',
  [LocaleEnum.Czech]: 'Czech',
  [LocaleEnum.Hungarian]: 'Hungarian',
  [LocaleEnum.Romanian]: 'Romanian',
  [LocaleEnum.Slovak]: 'Slovak',
  [LocaleEnum.Bulgarian]: 'Bulgarian',
  [LocaleEnum.Croatian]: 'Croatian',
  [LocaleEnum.Greek]: 'Greek',
  [LocaleEnum.Hebrew]: 'Hebrew',
  [LocaleEnum.Indonesian]: 'Indonesian',
  [LocaleEnum.Malay]: 'Malay',
  [LocaleEnum.Thai]: 'Thai',
  [LocaleEnum.Vietnamese]: 'Vietnamese',
  [LocaleEnum.Ukrainian]: 'Ukrainian',
  [LocaleEnum.Persian]: 'Persian',
  [LocaleEnum.Hindi]: 'Hindi',
  [LocaleEnum.Bengali]: 'Bengali',
  [LocaleEnum.Urdu]: 'Urdu',
  [LocaleEnum.Swahili]: 'Swahili',
};

export function isLocaleEnum(value: unknown): value is LocaleEnum {
  return (LocaleEnumValues as readonly unknown[]).includes(value);
}
