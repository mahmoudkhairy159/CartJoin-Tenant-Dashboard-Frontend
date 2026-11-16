import * as enums from '@domain/enums';

export type EnumHue = 'Green' | 'Rose' | 'Amber' | 'Grey' | 'Blue' | 'Teal' | 'Violet' | 'Clay';
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

const hues: readonly EnumHue[] = [
  'Blue',
  'Teal',
  'Violet',
  'Clay',
  'Green',
  'Rose',
  'Amber',
  'Grey',
];
const variants: Record<StatusChipVariant, EnumHue> = {
  success: 'Green',
  danger: 'Rose',
  warning: 'Amber',
  muted: 'Grey',
  neutral: 'Grey',
  info: 'Blue',
  progress: 'Teal',
  caution: 'Clay',
};

/** Names come from generated enum constants, never translated display text. */
function semanticHue(name: string): EnumHue | undefined {
  const key = name.toLowerCase().replace(/[ -]/g, '_');
  if (/^(inactive|disabled|draft|archived|expired|closed|unread|false)$/.test(key)) return 'Grey';
  if (
    /^(failed|failure|cancelled|canceled|rejected|disputed|blocked|suspended|error|self_deleted)$/.test(
      key,
    )
  )
    return 'Rose';
  if (/^(pending|pending_.*|awaiting|awaiting_.*|under_review|queued|on_hold)$/.test(key))
    return 'Amber';
  if (
    /^(success|succeeded|successful|paid|active|enabled|delivered|approved|completed|confirmed|verified|applied|sent|true)$/.test(
      key,
    )
  )
    return 'Green';
  return undefined;
}

function entriesFor(name: string, labels: Readonly<Record<string, string>>): [string, string][] {
  const source = enums[name as keyof typeof enums];
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    return Object.entries(source).map(([key, value]) => [String(value), key]);
  }
  // Local display-only enums (health, booleans) retain stable wire keys.
  return Object.keys(labels).map((key) => [key, key]);
}

/**
 * Reserve semantic hues first; assign remaining categories in wire-key order.
 * Repeated semantic states keep their hue but get distinct shades. The same
 * rule covers enums larger than eight values without extending the palette.
 */
export function enumColor(
  name: string,
  value: string | number,
  labels: Readonly<Record<string, string>>,
  variant: StatusChipVariant | null = null,
): string {
  const entries = entriesFor(name, labels).sort(([a], [b]) =>
    a.localeCompare(b, 'en', { numeric: true }),
  );
  const assigned = new Map<string, EnumHue>();
  const used = new Set<EnumHue>();
  for (const [key, symbol] of entries) {
    const hue = semanticHue(symbol);
    if (hue) {
      assigned.set(key, hue);
      used.add(hue);
    }
  }
  for (const [key] of entries) {
    if (!assigned.has(key)) {
      const hue =
        hues.find((candidate) => !used.has(candidate)) ??
        hues[assigned.size % hues.length] ??
        'Grey';
      assigned.set(key, hue);
      used.add(hue);
    }
  }
  const key = String(value);
  // Explicit variants only apply to non-enum markers and boolean state chips.
  const boolean =
    entries.length <= 2 && entries.every(([id]) => ['0', '1', 'true', 'false'].includes(id));
  const hue =
    !name && (boolean || !entries.length)
      ? variant
        ? variants[variant]
        : key === '1' || key === 'true'
          ? 'Green'
          : 'Grey'
      : (assigned.get(key) ?? semanticHue(key) ?? (variant ? variants[variant] : 'Grey'));
  const peers = entries.filter(([id]) => assigned.get(id) === hue).map(([id]) => id);
  const shade =
    !name && boolean && hue === 'Grey' && ['1', 'true'].includes(key)
      ? 1
      : Math.max(0, peers.indexOf(key));
  const token = `var(--appEnum${hue})`;
  return shade === 0
    ? token
    : `color-mix(in srgb, ${token} ${Math.max(45, 100 - shade * 14)}%, var(--appHeadingColor))`;
}
