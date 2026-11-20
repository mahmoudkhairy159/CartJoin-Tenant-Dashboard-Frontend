import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { Order } from '@domain/models/order.model';
import {
  RefundCreatePayload,
  RefundMethod,
  RefundPreview,
  RefundPreviewLine,
} from '@domain/models/payment.model';
import { PaymentsApiService } from '../../../payments/services/payments-api.service';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { newIdempotencyKey } from '@shared/utils/idempotency';

const AMOUNT_PATTERN = /^(?!0(?:[.]0{1,2})?$)\d+(?:[.]\d{1,2})?$/;
const REASON_MAX = 1000;

/**
 * The order refund form.
 *
 * The **preview is the contract**: once it has answered, every input is capped
 * at what the server says is still refundable — per line by
 * `lines[].refundable_quantity`, in money by `total_refundable` — and the
 * refundable figures are displayed next to the inputs with the order's
 * currency code. Before the first preview the ordered quantity is the only cap
 * the client knows; the confirm button only exists behind a preview, so an
 * over-refund is always caught against server figures first.
 *
 * Any edit clears the quote (`invalidate()`), so the payload that gets
 * confirmed is always the payload that was previewed.
 *
 * The **idempotency key is generated once per submission attempt** and kept
 * across retries of the same payload — a timeout followed by "try again"
 * carries the same key, so the backend replays the original legs instead of
 * refunding twice. It is cleared only after a confirmed success, and any edit
 * that changes the payload signature starts a new attempt with a new key.
 *
 * The optional `reason` rides along for the audit trail (max 1000, matching
 * `StoreRefundRequest`).
 */
@Component({
  selector: 'app-order-refund',
  standalone: true,
  imports: [FormsModule, TranslatePipe, HasPermissionDirective, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <details class="card p-3 mb-3">
    <summary>{{ 'walletOps.refundPreview' | translate }}</summary>
    <fieldset [disabled]="busy()">
      @for (line of order().items ?? []; track line.id) {
        <label class="d-block"
          >{{ line.product_name }} · {{ 'walletOps.quantity' | translate }}
          <input
            type="number"
            min="0"
            [max]="maxFor(line)"
            [ngModel]="quantities()[line.id] ?? 0"
            (ngModelChange)="quantity(line.id, $event)"
          />
          @if (refundableQuantity(line.id) !== null) {
            <small class="muted-color">
              {{
                'walletOps.refundableQuantity' | translate: { count: refundableQuantity(line.id) }
              }}
              @if (refundableBalance(line.id); as balance) {
                · <bdi dir="ltr">{{ balance | money: currencyCode() }}</bdi>
              }
            </small>
          }
        </label>
      }
      <label
        >{{ 'walletOps.amount' | translate }}
        <input
          inputmode="decimal"
          [ngModel]="amount()"
          (ngModelChange)="amount.set($event); invalidate()"
      /></label>
      <label
        >{{ 'walletOps.refundReason' | translate }}
        <input
          type="text"
          dir="auto"
          [maxlength]="reasonMax"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event); invalidate()"
      /></label>
      <label
        >{{ 'walletOps.method' | translate }}
        <select [ngModel]="method()" (ngModelChange)="method.set($event); invalidate()">
          <option value="gateway">{{ 'walletOps.original' | translate }}</option>
          @if (walletDestinationAvailable()) {
            <option value="wallet">{{ 'walletOps.wallet' | translate }}</option>
          }
        </select>
      </label>
      <button type="button" [disabled]="!valid()" (click)="preview()">
        {{ 'walletOps.refundPreview' | translate }}
      </button>
      @if (quote(); as result) {
        <ul>
          @for (leg of result.legs; track $index) {
            <li>
              {{ 'walletOps.rail.' + leg.funding_rail | translate }} →
              {{ 'walletOps.destination.' + leg.destination | translate }} ·
              <bdi dir="ltr">{{ leg.amount | money: currencyCode() }}</bdi>
              @if (leg.settles_manually) {
                · {{ 'walletOps.manual' | translate }}
              }
            </li>
          }
        </ul>
        <p data-testid="refund-preview-total">
          {{
            'walletOps.totalRefundable'
              | translate: { amount: formatTotal(result.total_refundable) }
          }}
        </p>
        <button
          *appHasPermission="'refunds.create'"
          type="button"
          data-testid="refund-confirm"
          [disabled]="!confirmable()"
          (click)="issue()"
        >
          {{ 'walletOps.confirmRefund' | translate }}
        </button>
      }
    </fieldset>
    @if (message()) {
      <p role="status">{{ message() | translate }}</p>
    }
  </details>`,
})
export class OrderRefundComponent {
  private readonly api = inject(PaymentsApiService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);
  readonly order = input.required<Order>();
  readonly issued = output<void>();
  readonly walletDestinationAvailable = computed(() => !this.order().is_gift_card_purchase && !/[1-9]/.test(this.order().gift_card_total ?? '0'));
  readonly quantities = signal<Record<number, number>>({});
  readonly amount = signal('');
  readonly reason = signal('');
  readonly method = signal<RefundMethod>('gateway');
  /** The quote the operator can still confirm — cleared by any edit. */
  readonly quote = signal<RefundPreview | null>(null);
  /**
   * The lines of the **last answered preview**, kept apart from `quote` so an
   * edit after a preview clears only the confirmable result, not the caps:
   * the server's refundable quantity and balance stay pinned and the inputs
   * remain capped at them until the next preview replaces them.
   */
  private readonly lastPreviewLines = signal<readonly RefundPreviewLine[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly reasonMax = REASON_MAX;
  private intent?: { signature: string; key: string };

  readonly currencyCode = computed(() => this.currencyLookup.codeFor(this.order().currency_id));

  /** Lines of the last preview, keyed by order item, for caps and display. */
  private readonly previewLines = computed(
    () => new Map(this.lastPreviewLines().map((line) => [line.order_item_id, line])),
  );

  /** What the server says is still refundable on a line, if a preview exists. */
  refundableQuantity(lineId: number): number | null {
    return this.previewLines().get(lineId)?.refundable_quantity ?? null;
  }

  /**
   * The input cap for a line: the refundable quantity once a preview has
   * answered, the ordered quantity before that.
   */
  maxFor(line: { id: number; quantity: number }): number {
    return this.refundableQuantity(line.id) ?? line.quantity;
  }

  /** Per-line refundable money, for the summary under the preview. */
  refundableBalance(lineId: number): string | null {
    return this.previewLines().get(lineId)?.refundable_balance ?? null;
  }

  formatTotal(value: string): string {
    return `${value} ${this.currencyCode() ?? ''}`.trim();
  }

  quantity(id: number, value: number): void {
    this.quantities.update((rows) => ({ ...rows, [id]: value }));
    this.invalidate();
  }

  /**
   * An edit makes the on-screen inputs disagree with the quoted payload, so
   * only the **confirmable quote** is dropped. The last preview's lines stay:
   * they are the server's word on what is still refundable, and dropping them
   * would silently raise the caps back to the ordered quantity.
   */
  invalidate(): void {
    this.quote.set(null);
    this.message.set('');
  }

  valid(): boolean {
    const lines = this.order().items ?? [];
    const quantities = this.quantities();
    return (
      AMOUNT_PATTERN.test(this.amount().trim()) &&
      lines.some((line) => (quantities[line.id] ?? 0) > 0) &&
      lines.every((line) => {
        const count = quantities[line.id] ?? 0;
        const cap = this.maxFor(line);
        return Number.isInteger(count) && count >= 0 && count <= cap;
      })
    );
  }

  /**
   * The confirm gate: valid again **and** still within the preview's
   * refundable total — an amount edited after the preview re-invalidates the
   * quote anyway, so this guards the confirm button against a stale quote.
   */
  confirmable(): boolean {
    const quote = this.quote();
    if (!quote || !this.valid()) return false;
    return compareDecimal(this.amount().trim(), quote.total_refundable) <= 0;
  }

  private payload(): RefundCreatePayload {
    const reason = this.reason().trim();
    return {
      amount: this.amount().trim(),
      method: this.walletDestinationAvailable() ? this.method() : 'gateway',
      ...(reason ? { reason: reason.slice(0, REASON_MAX) } : {}),
      lines: (this.order().items ?? [])
        .filter((item) => (this.quantities()[item.id] ?? 0) > 0)
        .map((item) => ({ order_item_id: item.id, quantity: this.quantities()[item.id] })),
    };
  }

  preview(): void {
    if (this.busy() || !this.valid()) return;
    this.invalidate();
    this.busy.set(true);
    this.api
      .previewRefund(this.order().id, this.payload())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.lastPreviewLines.set(result?.lines ?? []);
          this.quote.set(result ?? null);
        },
        error: (error) => {
          this.busy.set(false);
          this.message.set(error.message || 'errors.generic');
        },
      });
  }

  issue(): void {
    if (this.busy() || !this.quote() || !this.confirmable()) return;
    const payload = this.payload();
    const signature = JSON.stringify([this.order().id, payload]);
    // One key per attempt: reused verbatim when the same submission is
    // retried after a failure, replaced only when the payload changes, and
    // dropped once the backend has confirmed the refund.
    if (this.intent?.signature !== signature) this.intent = { signature, key: newIdempotencyKey() };
    this.busy.set(true);
    this.api
      .createRefund(this.order().id, { ...payload, idempotency_key: this.intent.key })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.intent = undefined;
          this.invalidate();
          // The refund changed what is still refundable, so the last
          // preview's figures are stale too and are dropped with the form.
          this.lastPreviewLines.set([]);
          this.quantities.set({});
          this.amount.set('');
          this.reason.set('');
          this.message.set('returns.refund.success');
          this.issued.emit();
        },
        error: (error) => {
          this.busy.set(false);
          this.message.set(error.message || 'errors.generic');
        },
      });
  }
}

/** Exact string comparison of two non-negative decimal amounts (no floats). */
function compareDecimal(a: string, b: string): number {
  const [aWhole = '0', aFrac = ''] = a.split('.');
  const [bWhole = '0', bFrac = ''] = b.split('.');
  const scale = Math.max(aFrac.length, bFrac.length, 2);
  const aCents = BigInt(`${aWhole}${aFrac.padEnd(scale, '0')}`);
  const bCents = BigInt(`${bWhole}${bFrac.padEnd(scale, '0')}`);
  return aCents === bCents ? 0 : aCents > bCents ? 1 : -1;
}
