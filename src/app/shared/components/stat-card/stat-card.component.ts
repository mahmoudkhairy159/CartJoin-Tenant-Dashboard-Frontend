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
 * The tile is not actionable. Counts and money share one figure style (Plex Sans
 * 600, tabular). `icon` renders a muted glyph beside the label; `tone` colours the
 * hint line (success / warning / danger) so it can carry a delta.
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
      <span class="app-stat-card__label">
        @if (icon(); as iconClass) {
          <i [class]="iconClass" aria-hidden="true"></i>
        }
        {{ label() }}
      </span>
      <div class="app-stat-card__value" [class.app-stat-card__value--money]="money()">
        <bdi [attr.dir]="valueDir()"
          >{{ displayValue() }}
          @if (displayCurrency() && value() !== '—') {
            <span class="app-money__currency">{{ displayCurrency() }}</span>
          }
        </bdi>
      </div>
      @if (hint()) {
        <span class="app-stat-card__hint" [attr.data-tone]="tone()"
          ><bdi dir="auto">{{ hint() }}</bdi></span
        >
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
      container-type: inline-size;
    }
    .app-stat-card__label {
      display: inline-flex;
      align-items: center;
      gap: var(--cj-space-2);
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      line-height: var(--cj-leading-normal);
    }
    .app-stat-card__label i {
      font-size: var(--cj-text-base);
      line-height: 1;
    }
    .app-stat-card__hint {
      color: var(--cj-muted);
      font-size: var(--cj-text-xs);
      font-weight: var(--cj-weight-medium);
      line-height: var(--cj-leading-normal);
    }
    .app-stat-card__hint[data-tone='success'] {
      color: var(--cj-success);
    }
    .app-stat-card__hint[data-tone='warning'] {
      color: var(--cj-warning);
    }
    .app-stat-card__hint[data-tone='danger'] {
      color: var(--cj-danger);
    }
    /* One figure style per row: Plex Sans 600 tabular for counts and money alike. */
    .app-stat-card__value {
      color: var(--cj-ink);
      font-family: var(--appFontSans);
      /* 30px by default; long figures (billions, money with decimals) in a
         narrow two-up phone card step down to 20px before they ever wrap. */
      font-size: clamp(var(--cj-text-xl), 13cqi, var(--cj-text-3xl));
      font-weight: var(--cj-weight-semibold);
      font-variant-numeric: tabular-nums;
      line-height: var(--cj-leading-snug);
      overflow-wrap: anywhere;
    }
    .app-stat-card__value .app-money__currency {
      margin-inline-start: var(--cj-space-1);
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      font-weight: var(--cj-weight-medium);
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
