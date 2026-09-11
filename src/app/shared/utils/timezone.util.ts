/** IANA timezone identifiers, sorted for stable autocomplete ordering. */
export const IANA_TIMEZONES: readonly string[] = listIanaTimezones();

function listIanaTimezones(): readonly string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'timeZone') => string[];
  };

  if (typeof intl.supportedValuesOf === 'function') {
    return intl
      .supportedValuesOf('timeZone')
      .slice()
      .sort((left: string, right: string) => left.localeCompare(right));
  }

  return [];
}

/** Mirrors Laravel's `timezone` rule: must be a valid IANA identifier. */
export function isValidTimezone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    return false;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function filterTimezones(query: string, limit = 50): readonly string[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return IANA_TIMEZONES.slice(0, limit);
  }

  const matches: string[] = [];
  for (const zone of IANA_TIMEZONES) {
    if (zone.toLowerCase().includes(normalized)) {
      matches.push(zone);
      if (matches.length >= limit) {
        break;
      }
    }
  }

  return matches;
}
