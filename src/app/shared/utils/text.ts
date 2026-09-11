/**
 * Trims a free-text form value and collapses "the operator left it blank" to
 * `null`.
 *
 * Every backend `nullable` string column wants `null` rather than `""` — an
 * empty string passes `nullable` but stores a meaningless blank. Declared once
 * so a feature cannot ship a variant that sends `''`.
 */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
