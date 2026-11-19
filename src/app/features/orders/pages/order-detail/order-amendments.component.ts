import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, forkJoin, Observable, Subscription } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { OrderItem } from '@domain/models/order.model';

const addressFields = ['first_name', 'last_name', 'phone', 'address_line_1', 'address_line_2', 'city', 'state', 'country', 'postal_code'] as const;
type AddressField = (typeof addressFields)[number];
type ShippingAddress = Record<AddressField, string | null>;
type Receipt = { revision: number; reason: string; created_at: string };
interface AddressState {
  editable: boolean;
  address: ShippingAddress | null;
  receipts: Receipt[];
  revision: number;
}
interface ReductionState {
  editable: boolean;
  revision: number;
  lines: { order_item_id: number; remaining: number }[];
  receipts: (Receipt & { id: number; state: 'pending' | 'settled' | 'attention' | 'abandoned'; amount: string; can_abandon: boolean })[];
}

@Component({
  selector: 'app-order-amendments',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-amendments.component.html',
})
export class OrderAmendmentsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroy = inject(DestroyRef);
  readonly orderId = input.required<number>();
  readonly items = input.required<readonly OrderItem[]>();
  readonly addressCorrected = output<void>();
  readonly addressState = signal<AddressState | undefined>(undefined);
  readonly reductionState = signal<ReductionState | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly fields = addressFields;
  readonly optional = new Set<AddressField>(['address_line_2', 'state', 'postal_code']);
  address: ShippingAddress | null = null;
  addressReason = '';
  reductionReason = '';
  quantities: Record<number, number | undefined> = {};
  abandonReasons: Record<number, string | undefined> = {};
  private work?: Subscription;
  private requestVersion = 0;
  private readonly commandKeys = new Map<string, { fingerprint: string; key: string }>();

  constructor() {
    effect(() => {
      const orderId = this.orderId();
      untracked(() => {
        this.work?.unsubscribe();
        this.addressState.set(undefined);
        this.reductionState.set(undefined);
        this.commandKeys.clear();
        this.address = null;
        this.quantities = {};
        this.abandonReasons = {};
        this.addressReason = '';
        this.reductionReason = '';
        this.load(orderId);
      });
    });
  }

  load(orderId = this.orderId()): void {
    this.run(forkJoin({
      address: this.api.get<AddressState>(`orders/${orderId}/address-corrections`),
      reductions: this.api.get<ReductionState>(`orders/${orderId}/quantity-reductions`),
    }), ({ address, reductions }) => {
      this.addressState.set(address);
      this.address = address?.address ? { ...address.address } : null;
      this.reductionState.set(reductions);
    });
  }

  correctAddress(): void {
    const state = this.addressState();
    if (!this.address || !state?.editable || this.busy() || !this.addressReason.trim()) return;
    this.submit('address-corrections', {
      expected_revision: state.revision,
      reason: this.addressReason.trim(),
      address: this.address,
    }, () => {
      this.addressReason = '';
      this.addressCorrected.emit();
    });
  }

  reduceQuantity(): void {
    const state = this.reductionState();
    if (!state?.editable || this.busy() || !this.reductionReason.trim()) return;
    const lines = state.lines.flatMap((line) => {
      const quantity = this.quantities[line.order_item_id] ?? 0;
      return quantity ? [{ order_item_id: line.order_item_id, quantity }] : [];
    });
    if (lines.length === 0) return;
    this.submit('quantity-reductions', {
      expected_revision: state.revision,
      reason: this.reductionReason.trim(),
      lines,
    }, () => { this.reductionReason = ''; this.quantities = {}; });
  }

  itemName(id: number): string {
    const line = this.items().find((item) => item.id === id);
    return line?.product_name ?? line?.sku ?? `#${id}`;
  }

  abandon(id: number): void {
    const state = this.reductionState();
    const reason = this.abandonReasons[id]?.trim();
    if (!reason || this.busy() || !state?.receipts.some((receipt) => receipt.id === id && receipt.can_abandon)) return;
    this.submit(`quantity-reductions/${id}/abandon`, {
      expected_revision: state.revision,
      reason,
    }, () => { delete this.abandonReasons[id]; });
  }

  private submit(action: string, payload: object, clear: () => void): void {
    const fingerprint = JSON.stringify(payload);
    let entry = this.commandKeys.get(action);
    if (!entry || entry.fingerprint !== fingerprint) {
      entry = { fingerprint, key: crypto.randomUUID() };
      this.commandKeys.set(action, entry);
    }
    this.run(this.api.post(`orders/${this.orderId()}/${action}`, { ...payload, command_id: entry.key }), () => {
      this.commandKeys.delete(action);
      clear();
      this.load();
    });
  }

  private run<T>(request: Observable<T>, success: (result: T) => void): void {
    const version = ++this.requestVersion;
    this.busy.set(true);
    this.error.set(false);
    this.work = request.pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (version === this.requestVersion) this.busy.set(false); }),
    ).subscribe({
      next: (value) => success(value),
      error: () => this.error.set(true),
    });
  }
}
