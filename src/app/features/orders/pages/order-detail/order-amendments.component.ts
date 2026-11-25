import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, forkJoin, Observable, Subscription } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { OrderItem } from '@domain/models/order.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { BuyerChangeRequest, BuyerChangeReview } from '../../models/order-servicing.models';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';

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
  imports: [MoneyPipe,
    ActionButtonComponent,
    AlertComponent,
    FormsModule,
    LoadingBlockComponent,
    LocalDateTimePipe,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-amendments.component.html',
  styleUrl: './order-amendments.component.scss',
})
export class OrderAmendmentsComponent {
  private readonly api = inject(ApiClient);
  private readonly ordersApi = inject(OrdersApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly orderId = input.required<number>();
  readonly items = input.required<readonly OrderItem[]>();
  readonly addressCorrected = output<void>();
  readonly addressState = signal<AddressState | undefined>(undefined);
  readonly reductionState = signal<ReductionState | undefined>(undefined);
  private readonly amendmentBusy = signal(false);
  private readonly buyerRequestsBusy = signal(false);
  private readonly buyerReviewing = signal(false);
  readonly busy = computed(() => this.amendmentBusy() || this.buyerReviewing());
  readonly buyerBusy = computed(() => this.busy() || this.buyerRequestsBusy());
  readonly error = signal(false);
  readonly buyerError = signal<string | null>(null);
  private readonly scope = computed(() => {
    const actor = this.session.tenantAdmin();
    const credential = this.session.credential();
    if (!actor || !credential || !this.permissions.has(actor.role, ORDER_PERMISSIONS.amend)) return null;
    return `${actor.tenant_id}:${actor.id}:${credential.sessionId ?? ''}:${this.orderId()}`;
  });
  private readonly buyerPage = signal<{ scope: string; result: Paginated<BuyerChangeRequest> } | null>(null);
  readonly buyerRequests = computed(() => {
    const page = this.buyerPage();
    return page?.scope === this.scope() ? page.result : null;
  });
  readonly fields = addressFields;
  readonly optional = new Set<AddressField>(['address_line_2', 'state', 'postal_code']);
  address: ShippingAddress | null = null;
  addressReason = '';
  reductionReason = '';
  quantities: Record<number, number | undefined> = {};
  abandonReasons: Record<number, string | undefined> = {};
  buyerReviewReasons: Record<number, string | undefined> = {};
  private work?: Subscription;
  private buyerWork?: Subscription;
  private requestVersion = 0;
  private buyerRequestVersion = 0;
  private readonly commandKeys = new Map<string, { fingerprint: string; key: string }>();

  constructor() {
    effect(() => {
      const scope = this.scope();
      untracked(() => {
        this.work?.unsubscribe();
        this.buyerWork?.unsubscribe();
        this.addressState.set(undefined);
        this.reductionState.set(undefined);
        this.buyerPage.set(null);
        this.buyerError.set(null);
        this.commandKeys.clear();
        this.address = null;
        this.quantities = {};
        this.abandonReasons = {};
        this.addressReason = '';
        this.reductionReason = '';
        this.buyerReviewReasons = {};
        if (scope) this.refresh();
      });
    });
  }

  refresh(): void {
    this.load();
    this.loadBuyerRequests();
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

  loadBuyerRequests(page = this.buyerRequests()?.pagination.current_page ?? 1, clearError = true): void {
    const scope = this.scope();
    if (!scope) return;
    if (clearError) this.buyerError.set(null);
    this.runBuyerRequest(this.ordersApi.buyerChangeRequests(this.orderId(), page), (result) => {
      if (result) this.buyerPage.set({ scope, result });
    }, this.showBuyerError);
  }

  reviewBuyerRequest(id: number, decision: BuyerChangeReview['decision']): void {
    const request = this.buyerRequests()?.items.find((item) => item.id === id && item.decision === 'pending');
    const reason = this.buyerReviewReasons[id]?.trim();
    if (!request || this.buyerBusy() || (decision === 'decline' && !reason) || (reason?.length ?? 0) > 500) return;

    this.buyerError.set(null);
    this.runBuyerRequest(this.ordersApi.reviewBuyerChange(this.orderId(), id, {
      decision,
      revision: request.revision,
      ...(reason ? { reason } : {}),
    }), (updated) => {
      if (updated) {
        this.buyerPage.update((page) => page && {
          ...page,
          result: { ...page.result, items: page.result.items.map((item) => item.id === id ? updated : item) },
        });
      }
      delete this.buyerReviewReasons[id];
      this.loadBuyerRequests();
      if (decision === 'approve') this.load();
    }, (error) => {
      this.showBuyerError(error);
      if (error.statusCode === 409) {
        this.loadBuyerRequests(undefined, false);
        this.load();
      }
    }, true);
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
    const scope = this.scope();
    if (!scope) return;
    const version = ++this.requestVersion;
    this.work?.unsubscribe();
    this.amendmentBusy.set(true);
    this.error.set(false);
    this.work = request.pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (version === this.requestVersion) this.amendmentBusy.set(false); }),
    ).subscribe({
      next: (value) => { if (scope === this.scope()) success(value); },
      error: () => { if (scope === this.scope()) this.error.set(true); },
    });
  }

  private readonly showBuyerError = (error: ApiError): void => {
    this.buyerError.set(error.message || 'orderAmendments.buyer.failed');
  };

  private runBuyerRequest<T>(request: Observable<T>, success: (value: T) => void, failed: (error: ApiError) => void, reviewing = false): void {
    const scope = this.scope();
    if (!scope) return;
    const version = ++this.buyerRequestVersion;
    this.buyerWork?.unsubscribe();
    this.buyerRequestsBusy.set(true);
    this.buyerReviewing.set(reviewing);
    this.buyerWork = request.pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => {
        if (version === this.buyerRequestVersion) {
          this.buyerRequestsBusy.set(false);
          this.buyerReviewing.set(false);
        }
      }),
    ).subscribe({
      next: (value) => { if (scope === this.scope()) success(value); },
      error: (error: ApiError) => { if (scope === this.scope()) failed(error); },
    });
  }
}
