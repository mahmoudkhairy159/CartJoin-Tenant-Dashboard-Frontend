import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { Order } from '@domain/models/order.model';
import { RefundCreatePayload, RefundMethod, RefundPreview } from '@domain/models/payment.model';
import { PaymentsApiService } from '../../../payments/services/payments-api.service';
import { newIdempotencyKey } from '@shared/utils/idempotency';

@Component({
  selector: 'app-order-refund',
  standalone: true,
  imports: [FormsModule, TranslatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="card p-3 mb-3">
      <summary>{{ 'walletOps.refundPreview' | translate }}</summary>
      <fieldset [disabled]="busy()">
        @for (line of order().items ?? []; track line.id) {
          <label class="d-block">{{ line.product_name }} · {{ 'walletOps.quantity' | translate }}
            <input type="number" min="0" [max]="line.quantity" [ngModel]="quantities()[line.id] ?? 0"
              (ngModelChange)="quantity(line.id, $event)" />
          </label>
        }
        <label>{{ 'walletOps.amount' | translate }} <input inputmode="decimal" [ngModel]="amount()" (ngModelChange)="amount.set($event); invalidate()" /></label>
        <label>{{ 'walletOps.method' | translate }}
          <select [ngModel]="method()" (ngModelChange)="method.set($event); invalidate()">
            <option value="gateway">{{ 'walletOps.original' | translate }}</option>
            @if (walletDestinationAvailable()) {
              <option value="wallet">{{ 'walletOps.wallet' | translate }}</option>
            }
          </select>
        </label>
        <button type="button" [disabled]="!valid()" (click)="preview()">{{ 'walletOps.refundPreview' | translate }}</button>
        @if (quote(); as result) {
          <ul>
            @for (leg of result.legs; track $index) {
              <li>{{ 'walletOps.rail.' + leg.funding_rail | translate }} → {{ 'walletOps.destination.' + leg.destination | translate }}
                · {{ leg.amount }} @if (leg.settles_manually) { · {{ 'walletOps.manual' | translate }} }
              </li>
            }
          </ul>
          <button *appHasPermission="'refunds.create'" type="button" (click)="issue()">{{ 'walletOps.confirmRefund' | translate }}</button>
        }
      </fieldset>
      @if (message()) { <p role="status">{{ message() | translate }}</p> }
    </details>`,
})
export class OrderRefundComponent {
  private readonly api = inject(PaymentsApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly order = input.required<Order>();
  readonly issued = output<void>();
  readonly walletDestinationAvailable = computed(() => !this.order().is_gift_card_purchase && !/[1-9]/.test(this.order().gift_card_total ?? '0'));
  readonly quantities = signal<Record<number, number>>({});
  readonly amount = signal('');
  readonly method = signal<RefundMethod>('gateway');
  readonly quote = signal<RefundPreview | null>(null);
  readonly busy = signal(false);
  readonly message = signal('');
  private intent?: {signature: string; key: string};

  quantity(id: number, value: number): void {
    this.quantities.update(rows => ({...rows, [id]: value}));
    this.invalidate();
  }

  invalidate(): void { this.quote.set(null); this.message.set(''); }

  valid(): boolean {
    const lines = this.order().items ?? [];
    const quantities = this.quantities();
    return /^(?!0(?:[.]0{1,2})?$)\d+(?:[.]\d{1,2})?$/.test(this.amount().trim()) &&
      lines.some(line => (quantities[line.id] ?? 0) > 0) &&
      lines.every(line => {
        const count = quantities[line.id] ?? 0;
        return Number.isInteger(count) && count >= 0 && count <= line.quantity;
      });
  }

  private payload(): RefundCreatePayload {
    return {amount: this.amount().trim(), method: this.walletDestinationAvailable() ? this.method() : 'gateway', lines: (this.order().items ?? [])
      .filter(item => (this.quantities()[item.id] ?? 0) > 0)
      .map(item => ({order_item_id: item.id, quantity: this.quantities()[item.id]}))};
  }

  preview(): void {
    if (this.busy() || !this.valid()) return;
    this.invalidate();
    this.busy.set(true);
    this.api.previewRefund(this.order().id, this.payload()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.busy.set(false); this.quote.set(result ?? null); },
      error: error => { this.busy.set(false); this.message.set(error.message || 'errors.generic'); },
    });
  }

  issue(): void {
    if (this.busy() || !this.quote() || !this.valid()) return;
    const payload = this.payload();
    const signature = JSON.stringify([this.order().id, payload]);
    if (this.intent?.signature !== signature) this.intent = { signature, key: newIdempotencyKey() };
    this.busy.set(true);
    this.api.createRefund(this.order().id, {...payload, idempotency_key: this.intent.key}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.intent = undefined;
        this.invalidate();
        this.quantities.set({});
        this.amount.set('');
        this.message.set('returns.refund.success');
        this.issued.emit();
      },
      error: error => { this.busy.set(false); this.message.set(error.message || 'errors.generic'); },
    });
  }
}
