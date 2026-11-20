import { OrderRefundComponent } from './order-refund.component';
import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { OrderAmendmentsComponent } from './order-amendments.component';
import { StatusTimelineComponent } from '@shared/components/status-timeline/status-timeline.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import {
  Order,
  OrderAddress,
  canTransitionOrder,
  isTerminalOrderStatus,
} from '@domain/models/order.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { downloadBlob } from '@shared/utils/download-blob';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipping/shipping.permissions';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  orderItemColumns,
  orderStatusLabels,
  orderStatusVariant,
  orderTotalRows,
  paymentStatusLabels,
  paymentStatusVariant,
  shippingStatusLabels,
  shippingStatusVariant,
} from '../order-views';

/**
 * One order: what was bought, what it cost, where it is, and what the store can
 * do about it.
 *
 * **Only legal status moves are offered**, mirroring `OrderService`'s
 * transition map. An illegal one throws server-side, and rendering a button for
 * it would teach the operator nothing.
 *
 * **Cancelling is offered separately** from the other moves even though
 * `cancelled` is in the same map, because it is a different route with its own
 * permission key and its own field name (`reason`, not `comment`). A role can
 * be allowed to advance an order without being allowed to cancel one.
 *
 * Notes default to **internal**, matching the controller's own default — a note
 * the customer can see is the deliberate choice, not the accident.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OrderRefundComponent,
    OrderAmendmentsComponent,
    LifecycleCardComponent,
    StatusTimelineComponent,
    BidiTranslateComponent,
    NgTemplateOutlet,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    MatButtonModule,
    RouterLink,
    StatusChipComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly packingPermissions = SHIPMENT_PERMISSIONS;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.orderId()));

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly order = signal<Order | null>(null);
  readonly orderId = signal<number | null>(null);
  readonly settlementBusy = signal(false);

  retrySettlement(reason: string): void {
    const record = this.order();
    if (
      !record?.wallet_settlement_blocked_at ||
      record.wallet_settlement_attempts == null ||
      !reason.trim() ||
      this.settlementBusy()
    )
      return;
    this.settlementBusy.set(true);
    this.api
      .retryWalletSettlement(record.id, record.wallet_settlement_attempts, reason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.settlementBusy.set(false);
          if (record.id === this.orderId()) this.reload();
        },
        error: (error) => {
          this.settlementBusy.set(false);
          this.toast.error(error.message || 'errors.generic');
          if (record.id === this.orderId()) this.reload();
        },
      });
  }

  retryGiftCardSettlement(reason: string): void {
    const record = this.order();
    if (!record?.gift_card_settlement_blocked_at || record.gift_card_settlement_attempts == null || !reason.trim() || this.settlementBusy()) {
      return;
    }
    this.settlementBusy.set(true);
    this.api.retryGiftCardSettlement(record.id, record.gift_card_settlement_attempts, reason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.settlementBusy.set(false);
          if (record.id === this.orderId()) this.reload();
        },
        error: (error: ApiError) => {
          this.settlementBusy.set(false);
          this.toast.error(error.message || 'errors.generic');
          if (record.id === this.orderId()) this.reload();
        },
      });
  }

  readonly confirmationBusy = signal(false);
  readonly addingNote = signal(false);
  /**
   * A refetch of an order already on screen — after a status change, a
   * cancellation or a new note. Kept apart from `status`, which would swap the
   * whole page for a loading block and throw the operator back to the top
   * every time they advanced an order.
   */
  readonly refreshing = signal(false);
  readonly noteError = signal<string | null>(null);

  downloadConfirmation(): void {
    const order = this.order();
    const admin = this.session.tenantAdmin();
    if (
      !order ||
      !admin ||
      this.confirmationBusy() ||
      !this.permissions.has(admin.role, this.permissionsMap.show)
    )
      return;

    this.confirmationBusy.set(true);
    this.api
      .confirmation(order.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.confirmationBusy.set(false)),
      )
      .subscribe({
        next: (blob) => {
          const current = this.session.tenantAdmin();
          if (
            this.order()?.id !== order.id ||
            current?.id !== admin.id ||
            current.tenant_id !== admin.tenant_id ||
            !this.permissions.has(current.role, this.permissionsMap.show)
          )
            return;
          if (!blob.size || !blob.type.startsWith('text/html')) {
            this.toast.error('orders.actions.confirmationFailed');
            return;
          }
          downloadBlob(blob, `order-${order.id}-confirmation.html`, this.document);
        },
        error: () => this.toast.error('orders.actions.confirmationFailed'),
      });
  }

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly shippingLabels = translatedComputed(() => shippingStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('orders.emptyValue'));

  readonly statusVariant = orderStatusVariant;
  readonly paymentVariant = paymentStatusVariant;
  readonly shippingVariant = shippingStatusVariant;

  readonly items = computed(() => this.order()?.items ?? []);
  readonly addresses = computed(() => {
    const order = this.order();
    const addresses = order?.addresses ?? [];
    const effectiveShippingAddress = order?.effective_shipping_address;

    return effectiveShippingAddress
      ? addresses.map((address) =>
          address.type === 'shipping' ? { ...address, ...effectiveShippingAddress } : address,
        )
      : addresses;
  });
  readonly notes = computed(() => {
    const notes = this.order()?.notes;
    return Array.isArray(notes)
      ? notes
          .filter((note) => typeof note?.body === 'string' && note.body.trim().length > 0)
          .sort((first, second) => second.id - first.id)
      : [];
  });

  readonly legacyNote = computed(() => {
    const order = this.order();
    const legacy = order?.legacy_note ?? (typeof order?.notes === 'string' ? order.notes : '');
    const body = legacy.trim();
    return body && !this.notes().some((note) => note.body.trim() === body) ? body : null;
  });

  /** Newest first: the most recent change is the one being acted on. */
  readonly timelineEntries = computed(() =>
    this.history().map((entry) => ({
      id: entry.id,
      from: entry.from_status,
      to: entry.to_status ?? '',
      at: entry.created_at,
      note: entry.comment,
    })),
  );
  readonly history = computed(() => [...(this.order()?.status_history ?? [])].reverse());

  readonly totals = computed(() => {
    const current = this.order();
    return current ? orderTotalRows(current) : [];
  });

  /** The order payload carries a `currency_id`, not a code. */
  readonly currencyCode = computed(() => this.currencyLookup.codeFor(this.order()?.currency_id));

  readonly itemColumns = translatedComputed(() =>
    orderItemColumns(this.i18n, this.locale, this.currencyCode()),
  );

  /**
   * `type` is a raw backend string (`billing` / `shipping`). It was rendered
   * verbatim, so an Arabic operator read the English word and any other value
   * would have shown a bare slug; it is now a translated heading, falling back
   * to the raw value rather than to nothing.
   */
  addressLabel(address: OrderAddress): string {
    const key = `orders.detail.addressTypes.${address.type}`;
    const label = this.i18n.instant(key);
    return label === key ? address.type : label;
  }

  addressName(address: OrderAddress): string {
    return [address.first_name, address.last_name].filter(Boolean).join(' ') || this.dash();
  }

  /** Street → city/state/postcode → country, skipping the blank parts. */
  addressLines(address: OrderAddress): readonly string[] {
    return [
      address.address_line_1,
      address.address_line_2,
      [address.city, address.state, address.postal_code].filter(Boolean).join(', '),
      address.country,
    ].filter((line): line is string => Boolean(line && line.trim()));
  }

  readonly placedAt = computed(() =>
    formatBackendUtcDateTime(
      this.order()?.placed_at ?? this.order()?.created_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  readonly isTerminal = computed(() => {
    const current = this.order();
    return current ? isTerminalOrderStatus(current.status) : false;
  });

  /**
   * The forward moves, excluding cancellation.
   *
   * Cancel has its own route, its own key and its own prompt, so it is offered
   * on its own rather than mixed in with "advance this order".
   */
  readonly availableTransitions = computed<readonly OrderStatus[]>(() => {
    const current = this.order();
    if (!current || current.settlement_review_at) {
      return [];
    }
    if (!this.permissions.has(this.session.tenantAdmin()?.role, ORDER_PERMISSIONS.updateStatus)) {
      return [];
    }
    return (Object.keys(this.statusLabels()) as OrderStatus[]).filter(
      (target) =>
        target !== OrderStatus.CANCELLED &&
        (target !== OrderStatus.REFUNDED ||
          current.payment_status === OrderPaymentStatus.REFUNDED) &&
        canTransitionOrder(current.status, target),
    );
  });

  readonly canCancel = computed(() => {
    const current = this.order();
    return (
      !!current &&
      current.can_cancel !== false &&
      !current.settlement_review_at &&
      canTransitionOrder(current.status, OrderStatus.CANCELLED) &&
      this.permissions.has(this.session.tenantAdmin()?.role, ORDER_PERMISSIONS.cancel)
    );
  });

  readonly noteForm = this.fb.group({
    body: ['', [Validators.required, Validators.maxLength(5000)]],
    is_internal: this.fb.control(true),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.orderId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.orderId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/orders']);
  }

  statusText(status: OrderStatus): string {
    return this.statusLabels()[status] ?? status;
  }

  /** Moves the order to `target`, after confirming what that means. */
  changeStatus(target: OrderStatus): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'orders.transitions.title',
        body: 'orders.transitions.prompt',
        bodyParams: { status: this.statusText(target), number: this.order()?.order_number ?? '' },
        confirmLabel: 'orders.transitions.confirm',
        destructive: false,
      },
      () => this.api.updateStatus(id, { status: target }, formWriteOptions()),
      {
        success: 'orders.transitions.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleTransitionError(error, id),
      },
    );
  }

  confirmCancel(): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'orders.cancel.title',
        body: 'orders.cancel.prompt',
        bodyParams: { number: this.order()?.order_number ?? '' },
        confirmLabel: 'orders.cancel.confirm',
        destructive: true,
      },
      () => this.api.cancel(id, {}, formWriteOptions()),
      {
        success: 'orders.cancel.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleTransitionError(error, id),
      },
    );
  }

  addNote(): void {
    const id = this.orderId();
    if (id === null || this.addingNote()) {
      return;
    }

    this.noteForm.markAllAsTouched();
    if (this.noteForm.invalid || !this.noteForm.controls.body.value.trim()) {
      this.noteError.set('orders.notes.errors.required');
      return;
    }

    this.noteError.set(null);
    this.addingNote.set(true);

    const raw = this.noteForm.getRawValue();
    this.api
      .addNote(id, { body: raw.body, is_internal: raw.is_internal }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addingNote.set(false);
          this.noteForm.reset({ body: '', is_internal: true });
          this.toast.success('orders.notes.added');
          // The route answers with the note, not the order, so the list of
          // notes has to be read back rather than appended to optimistically.
          this.load(id);
        },
        error: (error: ApiError) => {
          this.addingNote.set(false);
          this.noteError.set(error.message || 'errors.generic');
        },
      });
  }

  isInternal(note: { is_internal: boolean | 0 | 1 }): boolean {
    return note.is_internal === true || note.is_internal === 1;
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /**
   * A rejected transition is a 422, and it means the order moved underneath the
   * page — another operator, or an event from the payment provider. Surfacing
   * the server's reason and reloading shows what the state actually is now.
   */
  private handleTransitionError(
    error: { statusCode: number; message?: string },
    id: number,
  ): boolean {
    if (error.statusCode === 422) {
      this.toast.error(error.message || 'orders.transitions.illegal');
      this.load(id);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    const hasRecord = this.order() !== null;
    if (hasRecord) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .show(id)
      .pipe(
        tap((order) => {
          if (!order) {
            this.status.set('not-found');
            return;
          }
          this.order.set(order);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
