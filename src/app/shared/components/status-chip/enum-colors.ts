import * as enums from '@domain/enums';

/** The five semantic status tones of the design system. Nothing else paints a chip. */
export type ChipTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

const variantTones: Record<StatusChipVariant, ChipTone> = {
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  muted: 'neutral',
  neutral: 'neutral',
  info: 'info',
  progress: 'info',
  caution: 'warning',
};

/** Names come from generated enum constants, never translated display text. */
function semanticTone(name: string): ChipTone | undefined {
  const key = name.toLowerCase().replace(/[ -]/g, '_');
  if (/^(inactive|disabled|draft|archived|expired|closed|unread|false)$/.test(key))
    return 'neutral';
  if (
    /^(failed|failure|cancelled|canceled|rejected|disputed|blocked|suspended|error|self_deleted|declined|lost|returned_damaged|out_of_stock)$/.test(
      key,
    )
  )
    return 'danger';
  if (
    /^(pending|pending_.*|awaiting|awaiting_.*|under_review|queued|on_hold|partially_.*|low_stock|requires_action|overdue)$/.test(
      key,
    )
  )
    return 'warning';
  if (
    /^(processing|shipped|in_transit|out_for_delivery|scheduled|running|in_progress|ready_.*|picked_up|refunded|open)$/.test(
      key,
    )
  )
    return 'info';
  if (
    /^(success|succeeded|successful|paid|active|enabled|delivered|approved|completed|confirmed|verified|applied|sent|true|published|settled)$/.test(
      key,
    )
  )
    return 'success';
  return undefined;
}

function symbolFor(name: string, value: string | number): string | undefined {
  const source = enums[name as keyof typeof enums];
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    const match = Object.entries(source).find(([, member]) => String(member) === String(value));
    return match?.[0];
  }
  return undefined;
}

function isBooleanMarker(labels: Readonly<Record<string, string>>): boolean {
  const keys = Object.keys(labels);
  return keys.length <= 2 && keys.every((id) => ['0', '1', 'true', 'false'].includes(id));
}

/**
 * Resolve a chip's tone from the generated enum symbol (never from translated
 * copy), so the same state reads the same in English and Arabic. Statuses with
 * no semantic match are **neutral** — colour carries meaning or nothing.
 */
export function enumTone(
  name: string,
  value: string | number,
  labels: Readonly<Record<string, string>>,
  variant: StatusChipVariant | null = null,
): ChipTone {
  const key = String(value);
  if (name) {
    const symbol = symbolFor(name, value);
    return (symbol ? semanticTone(symbol) : undefined) ?? semanticTone(key) ?? 'neutral';
  }
  // Display-only markers and boolean state chips honour an explicit variant.
  if (variant) return variantTones[variant];
  if (isBooleanMarker(labels) || !Object.keys(labels).length) {
    return key === '1' || key === 'true' ? 'success' : 'neutral';
  }
  return semanticTone(key) ?? 'neutral';
}

/** CSS colour for a chip's strong text/dot. Kept for callers that only need a colour. */
export function enumColor(
  name: string,
  value: string | number,
  labels: Readonly<Record<string, string>>,
  variant: StatusChipVariant | null = null,
): string {
  const tone = enumTone(name, value, labels, variant);
  return tone === 'neutral' ? 'var(--cj-text)' : `var(--cj-${tone})`;
}
