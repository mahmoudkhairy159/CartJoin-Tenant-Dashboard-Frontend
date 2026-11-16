import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  booleanAttribute,
  input,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export type StatCardTone = 'neutral' | 'success' | 'warning' | 'danger';

/**
 * Tagus `single-stats-box` KPI tile, extracted from the dashboard so the
 * flat-aggregate finance screens — commission reports, wallet overview, gift
 * card overview, loyalty overview, reconciliation summaries — and the record
 * metrics on detail overviews render one consistent card instead of four
 * near-copies.
 *
 * `value` is projected as a **string**: every finance figure on those screens is
 * either a bcmath money string or an integer count, and neither may be routed
 * through a JS `number` (CLAUDE.md hard rule 6). The caller formats; this
 * component only presents.
 *
 * The tile is not actionable. Figures share primary ink; money uses the receipt face.
 * Legacy icon/tone inputs remain compatible with existing callers.
 *
 * Set `flat` when the card is already inside another card — the dashboard
 * nests one of these per KPI tile — so it drops its own shadow and bottom
 * margin instead of rendering a frame inside a frame. Without it the host has
 * to reach in with `::ng-deep`, which is deprecated and breaks encapsulation.
 */
@Component({
  selector: 'app-stat-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, NgTemplateOutlet],
  template: `
    @if (flat()) {
      <div class="app-stat-card app-stat-card--flat">
        <ng-container [ngTemplateOutlet]="content" />
      </div>
    } @else {
      <mat-card class="tagus-card app-stat-card mb-25"
        ><ng-container [ngTemplateOutlet]="content"
      /></mat-card>
    }
    <ng-template #content>
      <span class="app-stat-card__label">{{ label() }}</span>
      <div class="app-stat-card__value" [class.app-stat-card__value--money]="money()">
        <bdi [attr.dir]="valueDir()"
          >{{ displayValue() }}
          @if (displayCurrency() && value() !== '—') {
            <span class="app-money__currency">{{ displayCurrency() }}</span>
          }
        </bdi>
      </div>
      @if (hint()) {
        <span class="app-stat-card__hint">{{ hint() }}</span>
      }
      <div class="app-stat-card__action"><ng-content /></div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: 100%;
    }
    .app-stat-card {
      display: flex !important;
      flex-direction: column;
      gap: var(--appSpace2);
      block-size: 100%;
      min-block-size: var(--appStatMinHeight);
      padding: var(--appSpace5) !important;
    }
    .app-stat-card__label,
    .app-stat-card__hint {
      color: var(--appMutedTextColor);
      font-size: var(--appTextSmall);
      line-height: 1.5;
    }
    .app-stat-card__value {
      color: var(--appHeadingColor);
      font-family: var(--fontFamily);
      font-size: var(--appStatSize);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .app-stat-card__value--money {
      font-family: var(--appFontMono);
      font-size: var(--appSalesSize);
    }
    .app-stat-card__action {
      margin-block-start: auto;
    }
    .app-stat-card--flat {
      min-block-size: 0;
      padding: 0 !important;
      box-shadow: none;
      border: 0 !important;
      margin: 0;
    }
  `,
})
export class StatCardComponent {
  readonly label = input<string>('');
  readonly value = input.required<string>();
  readonly money = input(false, { transform: booleanAttribute });
  readonly currency = input<string | null>(null);
  private readonly moneyParts = computed(() =>
    this.money() ? /^(.*?)\s+([A-Z]{3})$/.exec(this.value()) : null,
  );
  readonly displayValue = computed(() => this.moneyParts()?.[1] ?? this.value());
  readonly displayCurrency = computed(() => this.currency() ?? this.moneyParts()?.[2] ?? null);
  readonly hint = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly tone = input<StatCardTone>('neutral');
  /**
   * Drop the card frame and the bottom margin for a tile that is already
   * inside a card (the dashboard nests one per KPI tile). Keeps the host from
   * having to `::ng-deep` into this component to undo its own chrome.
   */
  readonly flat = input(false, { transform: booleanAttribute });
  /**
   * Digits, signs and currency affixes read left-to-right even in Arabic, so a
   * numeric tile isolates as `ltr`; a textual one (a timestamp label, a status
   * word) stays `auto`.
   */
  readonly valueDir = input<'ltr' | 'auto'>('ltr');
}
