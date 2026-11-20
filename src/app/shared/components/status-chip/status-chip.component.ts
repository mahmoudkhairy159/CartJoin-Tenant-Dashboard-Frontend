import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { enumColor, enumTone, StatusChipVariant } from './enum-colors';
export type { StatusChipVariant } from './enum-colors';

/**
 * One badge recipe for list and detail enums. enumName identifies the generated
 * wire enum; labels only supply localized copy. Legacy variant classes remain
 * for consumers, while enum-colors owns every painted text/dot and tint color.
 */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"app-status-chip app-status-chip--" + resolvedVariant()',
    '[class.app-status-chip--outline]': 'outline()',
    '[attr.data-tone]': 'tone()',
  },
  template: `<span
    class="badge app-status-chip__badge"
    [class.delivered]="badgeClass() === 'delivered'"
    [class.outOfStock]="badgeClass() === 'outOfStock'"
  >
    @if (icon(); as iconClass) {
      <i [class]="iconClass" aria-hidden="true"></i>
    }
    <span class="app-status-chip__label">{{ label() }}</span>
  </span>`,
  styles: `
    :host {
      --chip-color: var(--cj-text);
      --chip-soft: var(--cj-sunken);
      display: inline-flex;
      max-width: 100%;
      vertical-align: middle;
    }
    :host([data-tone='success']) {
      --chip-color: var(--cj-success);
      --chip-soft: var(--cj-success-soft);
    }
    :host([data-tone='warning']) {
      --chip-color: var(--cj-warning);
      --chip-soft: var(--cj-warning-soft);
    }
    :host([data-tone='danger']) {
      --chip-color: var(--cj-danger);
      --chip-soft: var(--cj-danger-soft);
    }
    :host([data-tone='info']) {
      --chip-color: var(--cj-info);
      --chip-soft: var(--cj-info-soft);
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
      max-inline-size: 100%;
      padding: var(--appSpace1) var(--appSpace2) !important;
      border: var(--appHairlineWidth) solid transparent;
      border-radius: var(--appRadiusBadge) !important;
      background: var(--chip-soft) !important;
      color: var(--chip-color) !important;
      font-size: var(--cj-text-xs) !important;
      font-weight: var(--cj-weight-medium) !important;
      line-height: var(--cj-leading-normal);
      white-space: nowrap;
    }
    .badge::before {
      content: '';
      inline-size: 6px;
      block-size: 6px;
      flex: none;
      border-radius: 50%;
      background: currentColor;
    }
    .badge:has(i)::before {
      display: none;
    }
    .badge i {
      font-size: var(--appTextMeta) !important;
      line-height: 1;
    }
    .app-status-chip__label {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host(.app-status-chip--outline) .badge {
      background: transparent !important;
      border-color: var(--appBorderColor);
    }
  `,
})
export class StatusChipComponent {
  readonly displayLabel = input<string | null>(null);
  readonly enumName = input('');
  readonly tone = computed(() =>
    enumTone(this.enumName(), this.value(), this.labelMap(), this.variant()),
  );
  /** Strong text/dot colour for the resolved tone (kept for existing consumers). */
  readonly color = computed(() =>
    enumColor(this.enumName(), this.value(), this.labelMap(), this.variant()),
  );
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  readonly variant = input<StatusChipVariant | null>(null);
  /** Optional Remix Icon class rendered before the label. */
  readonly icon = input<string | null>(null);
  /** Bordered, unfilled chip for scope/meta markers rather than record states. */
  readonly outline = input(false);

  readonly resolvedVariant = computed<StatusChipVariant>(
    () => this.variant() ?? derivedVariant(this.value()),
  );

  /** Kept for existing consumers/tests that asserted the Tagus class names. */
  readonly badgeClass = computed<'delivered' | 'outOfStock' | null>(() => {
    switch (this.resolvedVariant()) {
      case 'success':
        return 'delivered';
      case 'danger':
        return 'outOfStock';
      default:
        return null;
    }
  });

  label(): string {
    return this.displayLabel() ?? this.labelMap()[this.value()] ?? String(this.value());
  }
}

function derivedVariant(value: string | number): StatusChipVariant {
  if (value === 1) {
    return 'success';
  }
  if (value === 0) {
    return 'danger';
  }
  return 'neutral';
}
