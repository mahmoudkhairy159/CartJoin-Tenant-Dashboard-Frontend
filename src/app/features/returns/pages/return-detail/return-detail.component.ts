import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormsModule,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { HttpContext } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, forkJoin, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  ReturnItemCondition,
  ReturnItemConditionValues,
} from '@domain/enums/return-item-condition';
import { ReturnRefundMethod, ReturnRefundMethodValues } from '@domain/enums/return-refund-method';
import { ReturnStatus } from '@domain/enums/return-status';
import {
  OrderReturn,
  ReturnMarkReceivedPayload,
  canTransitionReturn,
  isTerminalReturnStatus,
} from '@domain/models/order-return.model';
import { OrdersApiService } from '@features/orders/services/orders-api.service';
import { InventoryApiService } from '@features/inventory/services/inventory-api.service';
import { PaymentsApiService } from '@features/payments/services/payments-api.service';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formatMoney } from '@shared/pipes/money.pipe';
import { Order } from '@domain/models/order.model';
import { RefundPreview } from '@domain/models/payment.model';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { BostaReturnPickup, ReturnsApiService } from '../../services/returns-api.service';
import { returnItemColumns, returnStatusLabels, returnStatusVariant } from '../return-views';

/** One line of the inspection form. */
type InspectionGroup = FormGroup<{
  return_item_id: FormControl<number>;
  max_quantity: FormControl<number>;
  quantity_received: FormControl<number>;
  condition: FormControl<ReturnItemCondition>;
  restock: FormControl<boolean>;
}>;

/**
 * The order refund preview demands a non-zero `amount` it would allocate; the
 * figure shown to the operator is the response's `total_refundable`, which is
 * computed from the lines alone. See `refund()`.
 */
const NOMINAL_PREVIEW_AMOUNT = '0.01';

/**
 * One return, and the steps the store can take on it.
 *
 * The five steps map one-to-one onto backend routes and permission keys, and
 * the resulting status is a **consequence of the step**, never an argument.
 * Which step is offered comes from intersecting three things: what the status
 * machine allows next, what the role holds, and — for the inspection — whether
 * the goods have already been recorded.
 *
 * Two behaviours worth stating:
 *
 * - **Restock and refund are both reachable from `received`.** A return where
 *   nothing is fit to resell skips restocking entirely; the backend's
 *   `received → refunded` edge exists precisely for that, so this page offers
 *   both rather than forcing the sequence.
 * - **A refund method the store has not enabled answers 503**, not 422. That is
 *   an availability problem, and it gets its own message rather than reading as
 *   a validation failure.
 */
@Component({
  selector: 'app-return-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    StatusTimelineComponent,
    BidiTranslateComponent,
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslatePipe,
    MatCheckboxModule,
    MatSelectModule,
    EntitySelectComponent,
    FormsModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './return-detail.component.html',
  styleUrl: './return-detail.component.scss',
})
export class ReturnDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReturnsApiService);
  private readonly payments = inject(PaymentsApiService);
  private readonly orders = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = RETURN_PERMISSIONS;
  readonly conditions = ReturnItemConditionValues;
  readonly refundMethods = ReturnRefundMethodValues.filter((method) => method !== ReturnRefundMethod.EXCHANGE);

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly orderReturn = signal<OrderReturn | null>(null);
  readonly returnId = signal<number | null>(null);
  readonly busy = signal(false);
  /**
   * A refetch of a return already on screen — after approve, reject, receive,
   * restock or refund. Kept apart from `status`, which would swap the whole
   * page for a loading block and throw the operator back to the top after
   * every step.
   */
  readonly refreshing = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly pickup = signal<BostaReturnPickup | null>(null);
  readonly pickupBusy = signal(false);
  readonly pickupError = signal<string | null>(null);
  readonly pickupTracking = signal('');
  readonly pickupTrackingValid = computed(() => /^[A-Za-z0-9_-]{1,90}$/.test(this.pickupTracking().trim()));
  private pickupRequest = 0;

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly itemColumns = translatedComputed(() => returnItemColumns(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('returns.emptyValue'));
  readonly statusVariant = returnStatusVariant;

  readonly conditionLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      ReturnItemConditionValues.map((value) => [
        value,
        this.i18n.instant(`returns.conditions.${value}`),
      ]),
    ),
  );

  readonly refundMethodLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      ReturnRefundMethodValues.map((value) => [
        value,
        this.i18n.instant(`returns.refundMethods.${value}`),
      ]),
    ),
  );

  readonly items = computed(() => this.orderReturn()?.items ?? []);
  readonly shipments = computed(() => this.orderReturn()?.shipments ?? []);
  readonly timelineEntries = computed(() =>
    this.history().map((entry) => ({
      id: entry.id,
      from: entry.from_status,
      to: entry.to_status ?? '',
      at: entry.created_at,
      note: entry.comment,
    })),
  );
  readonly history = computed(() => [...(this.orderReturn()?.status_history ?? [])].reverse());

  readonly currentStatus = computed(() => this.orderReturn()?.status ?? null);

  readonly isTerminal = computed(() => {
    const status = this.currentStatus();
    return status !== null && isTerminalReturnStatus(status);
  });

  private can(permission: (typeof RETURN_PERMISSIONS)[keyof typeof RETURN_PERMISSIONS]): boolean {
    return this.permissions.has(this.session.tenantAdmin()?.role, permission);
  }

  private allows(target: ReturnStatus): boolean {
    const status = this.currentStatus();
    return status !== null && canTransitionReturn(status, target);
  }

  readonly canApprove = computed(
    () => this.allows(ReturnStatus.APPROVED) && this.can(RETURN_PERMISSIONS.approve),
  );
  readonly canReject = computed(
    () => this.allows(ReturnStatus.REJECTED) && this.can(RETURN_PERMISSIONS.reject),
  );
  readonly canMarkReceived = computed(
    () => this.allows(ReturnStatus.RECEIVED) && this.can(RETURN_PERMISSIONS.markReceived) &&
      !this.pickupBusy() && !this.pickup()?.has_unresolved_pickup,
  );
  readonly canRestock = computed(
    () => (this.orderReturn()?.can_restock ?? this.allows(ReturnStatus.RESTOCKED)) && this.can(RETURN_PERMISSIONS.restock),
  );
  readonly canCancel = computed(() => this.orderReturn()?.can_cancel === true && this.can(RETURN_PERMISSIONS.cancel));
  readonly unreceivedShipments = computed(() => this.shipments().filter((shipment) => !shipment.received_at && !shipment.missing_at));
  readonly itemName = (id: number): string => this.items().find((item) => item.id === id)?.product_name ?? `#${id}`;
  readonly restockableItems = computed(() => this.items().filter((item) => item.stock_disposition === 'pending'));
  private readonly inventory = inject(InventoryApiService);
  readonly locationSource: EntitySelectSource = (query) => this.inventory.locationOptionsSource(query);
  readonly restockLocations = signal<Record<number, number>>({});

  readonly canReconcileRefund = computed(() =>
    this.can(RETURN_PERMISSIONS.refund) && this.permissions.has(this.session.tenantAdmin()?.role, 'refunds.show') &&
    this.allows(ReturnStatus.REFUNDED) && !this.orderReturn()?.reconciled_refund_command_id);
  readonly reconcileForm = this.fb.group({
    refund_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]),
    reason: this.fb.control('', [Validators.required, Validators.minLength(10), Validators.maxLength(180)]),
  });

  readonly reconcileRefund = (): void => {
    this.reconcileForm.markAllAsTouched();
    const { refund_id, reason } = this.reconcileForm.getRawValue();
    if (!this.canReconcileRefund() || this.reconcileForm.invalid || !refund_id || reason.trim().length < 10) return;
    this.run((id) => this.api.reconcileRefund(id, refund_id, reason.trim(), formWriteOptions()), 'returnOperations.reconcileSuccess');
  };

  readonly selectRestockLocation = (itemId: number, locationId: number | null): void => {
    this.restockLocations.update((locations) => ({ ...locations, [itemId]: locationId ?? 0 }));
  };
  readonly canRefund = computed(
    () => this.allows(ReturnStatus.REFUNDED) && this.can(RETURN_PERMISSIONS.refund),
  );
  readonly canExchange = computed(
    () => this.orderReturn()?.can_exchange === true && this.can(RETURN_PERMISSIONS.exchange),
  );
  readonly canQueuePickup = computed(
    () => this.pickup()?.available === true && this.pickup()?.status === null &&
      this.canManagePickup(),
  );
  readonly canRecoverPickup = computed(
    () => this.pickup()?.can_recover === true && this.canManagePickup(),
  );

  readonly hasAnyAction = computed(
    () =>
      this.canApprove() ||
      this.canReject() ||
      this.canCancel() ||
      this.canMarkReceived() ||
      this.canRestock() ||
      this.canReconcileRefund() ||
      this.canRefund() ||
      this.canExchange(),
  );

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    { id: 'items', labelKey: 'returns.detail.items', icon: 'ri-shopping-bag-3-line' },
    { id: 'handling', labelKey: 'returns.detail.handling', icon: 'ri-tools-line' },
  ];

  /** Notes are the one field `PUT /returns/{id}` accepts. */
  readonly notesForm = this.fb.group({
    notes: this.fb.control<string>('', Validators.maxLength(2000)),
  });

  readonly rejectForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  readonly refundForm = this.fb.group({
    method: this.fb.control<ReturnRefundMethod>(ReturnRefundMethodValues[0]!, Validators.required),
  });

  readonly exchangeForm = this.fb.group({
    reason: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
  });

  readonly cancelReason = this.fb.control('', [Validators.required, Validators.maxLength(255)]);
  readonly missingParcelForm = this.fb.group({
    shipment_id: this.fb.control<number | null>(null, Validators.required),
    reason: this.fb.control('', [Validators.required, Validators.minLength(10), Validators.maxLength(255)]),
  });
  private receiptRequest?: { fingerprint: string; id: string };
  readonly inspectionForm = this.fb.group({
    shipment_id: this.fb.control<number | null>(null),
    items: this.fb.array<InspectionGroup>([]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.exchangeForm.reset();
      this.cancelReason.reset();
      this.missingParcelForm.reset();
      this.reconcileForm.reset();
      this.restockLocations.set({});
      this.receiptRequest = undefined;
      this.pickupRequest++;
      this.pickup.set(null);
      this.pickupBusy.set(false);
      this.pickupError.set(null);
      this.pickupTracking.set('');
      this.returnId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  get inspectionItems() {
    return this.inspectionForm.controls.items;
  }

  reload(): void {
    const id = this.returnId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/returns']);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  conditionText(condition: ReturnItemCondition | null): string {
    return condition === null ? this.dash() : (this.conditionLabels()[condition] ?? this.dash());
  }

  saveNotes(): void {
    this.run(
      (id) =>
        this.api.update(
          id,
          { notes: this.notesForm.getRawValue().notes || null },
          formWriteOptions(),
        ),
      'returns.notes.saved',
    );
  }

  approve(): void {
    const id = this.returnId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'returns.approve.title',
        body: 'returns.approve.prompt',
        bodyParams: { number: this.orderReturn()?.return_number ?? '' },
        confirmLabel: 'returns.actions.approve',
      },
      () => this.api.approve(id, {}, formWriteOptions()),
      {
        success: 'returns.approve.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleStepError(error, id),
      },
    );
  }

  reject(): void {
    this.rejectForm.markAllAsTouched();
    if (this.rejectForm.invalid) {
      this.actionError.set('returns.reject.errors.reasonRequired');
      return;
    }

    this.run(
      (id) =>
        this.api.reject(id, { reason: this.rejectForm.getRawValue().reason }, formWriteOptions()),
      'returns.reject.success',
    );
  }

  markReceived(finalize = true): void {
    if (!this.canMarkReceived() || this.busy()) return;
    this.inspectionForm.markAllAsTouched();
    const raw = this.inspectionForm.getRawValue();
    const items = raw.items
      .filter((item) => finalize || item.quantity_received > 0)
      .map(({ max_quantity: _maxQuantity, ...item }) => item);
    if (this.inspectionForm.invalid || (!finalize && !items.length && !raw.shipment_id && !this.unreceivedShipments().length)
      || (this.unreceivedShipments().length > 1 && (finalize || !raw.shipment_id))) {
      this.actionError.set('returnOperations.receiptInvalid');
      return;
    }

    const payload: ReturnMarkReceivedPayload = {
      items,
      finalize,
      shipment_id: raw.shipment_id ?? this.unreceivedShipments()[0]?.id,
    };
    const fingerprint = JSON.stringify([this.returnId(), payload]);
    if (this.receiptRequest?.fingerprint !== fingerprint) {
      this.receiptRequest = { fingerprint, id: crypto.randomUUID() };
    }
    payload.request_id = this.receiptRequest.id;
    this.run((id) => this.api.markReceived(id, payload, formWriteOptions()), 'returns.inspection.saved');
  }

  readonly cancelReturn = (): void => {
    this.cancelReason.markAsTouched();
    const reason = this.cancelReason.value.trim();
    if (!this.canCancel() || this.cancelReason.invalid || !reason) return;
    this.run((id) => this.api.cancel(id, reason, formWriteOptions()), 'returnOperations.cancelled');
  };

  closeMissingParcel(): void {
    this.missingParcelForm.markAllAsTouched();
    const { shipment_id: parcel, reason } = this.missingParcelForm.getRawValue();
    if (!this.canMarkReceived() || this.missingParcelForm.invalid || !parcel || reason.trim().length < 10
      || !this.unreceivedShipments().some((shipment) => shipment.id === parcel)) return;
    this.run((id) => this.api.closeMissingShipment(id, parcel, reason.trim(), formWriteOptions()), 'returnOperations.missingSaved');
  }

  restock(): void {
    const id = this.returnId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'returns.restock.title',
        body: 'returns.restock.prompt',
        confirmLabel: 'returns.actions.restock',
      },
      () => this.api.restock(id, formWriteOptions(), this.restockableItems()
        .flatMap((item) => this.restockLocations()[item.id]
          ? [{ return_item_id: item.id, location_id: this.restockLocations()[item.id]! }]
          : [])),
      {
        success: 'returns.restock.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleStepError(error, id),
      },
    );
  }

  /**
   * Context for the reads that decorate the refund confirmation: neither the
   * preview nor the order-currency lookup may raise the global forbidden toast
   * or the global loading bar — they are best-effort, and a failure falls back
   * to a plain confirmation.
   */
  private readonly quietReadContext = (): { context: HttpContext } => ({
    context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
  });

  refund(): void {
    const id = this.returnId();
    const current = this.orderReturn();
    if (id === null || !current || this.busy() || !this.canRefund()) {
      return;
    }

    const method = this.refundForm.getRawValue().method;
    this.actionError.set(null);

    const confirmRefund = (amount: string | null, currency: string | undefined): void => {
      this.confirm.run(
        {
          title: 'returns.refund.title',
          ...(amount === null
            ? { body: 'returns.refund.confirmPlain' }
            : {
                body: 'returns.refund.confirmBody',
                bodyParams: {
                  amount: formatMoney(amount, this.locale, currency),
                  method: this.refundMethodLabels()[method] ?? method,
                },
              }),
          confirmLabel: 'returns.actions.refund',
        },
        () => {
          this.busy.set(true);
          return this.api
            .refund(id, { method }, formWriteOptions())
            .pipe(finalize(() => this.busy.set(false)));
        },
        {
          success: 'returns.refund.success',
          onSuccess: (updated) => {
            if (updated) {
              this.receiptRequest = undefined;
              this.apply(updated);
            } else {
              this.load(id);
            }
          },
          onError: (error) => this.handleStepError(error, id),
        },
      );
    };

    // The order refund preview is gated on `refunds.show`, which a return
    // refund does not require (`returns.refund` alone may confirm it). Without
    // the grant — or when the preview fails for any reason, 403 included — the
    // refund goes ahead from a plain confirmation. It is never blocked by the
    // decoration, and the fallback stays quiet (see `quietReadContext`).
    if (!this.permissions.has(this.session.tenantAdmin()?.role, 'refunds.show')) {
      confirmRefund(null, undefined);
      return;
    }

    // `ReturnService::refund` refunds **received** quantities — it maps the
    // return's `quantity_received > 0` lines onto the order (verified against
    // Modules/OrderReturn) — so the preview asks for exactly those lines, not
    // the customer's requested counts.
    const lines = (current.items ?? [])
      .filter((item) => (item.quantity_received ?? 0) > 0)
      .map((item) => ({ order_item_id: item.order_item_id, quantity: item.quantity_received }));
    if (lines.length === 0) {
      // Nothing received yet: the backend refuses the refund with
      // `nothing-to-refund`, and no preview figure can exist to show.
      confirmRefund(null, undefined);
      return;
    }

    // No returns-specific refund-preview route exists (verified against
    // `Modules/OrderReturn/routes/tenant-api.php`), and the return payload
    // carries no refundable total or currency. The refund endpoint itself
    // computes the amount through Refund's `refundableBalanceForLines` for
    // exactly these lines, so the **order** refund preview — the same routine,
    // same lines — is the server-computed figure to show. Its `amount` field
    // is required and must be non-zero, hence the nominal `0.01`; the answer's
    // `total_refundable` is independent of it. The order itself is read only
    // for its currency, so the confirm can name the code.
    this.busy.set(true);
    forkJoin({
      preview: this.payments
        .previewRefund(
          current.order_id,
          {
            method: method === ReturnRefundMethod.STORE_CREDIT ? 'wallet' : 'gateway',
            lines,
            amount: NOMINAL_PREVIEW_AMOUNT,
          },
          this.quietReadContext(),
        )
        .pipe(catchError(() => of<RefundPreview | undefined>(undefined))),
      order: this.orders
        .show(current.order_id, this.quietReadContext())
        .pipe(catchError(() => of<Order | undefined>(undefined))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ preview, order }) => {
        this.busy.set(false);
        if (!preview) {
          confirmRefund(null, undefined);
          return;
        }
        confirmRefund(
          preview.total_refundable,
          this.currencyLookup.codeFor(order?.currency_id ?? null),
        );
      });
  }

  exchange(): void {
    const reason = this.exchangeForm.getRawValue().reason.trim();
    if (this.exchangeForm.invalid || reason.length < 10) {
      this.exchangeForm.markAllAsTouched();
      this.actionError.set('returns.exchange.invalidReason');
      return;
    }
    this.run(
      (id) => this.api.exchange(id, reason, formWriteOptions()),
      'returns.exchange.success',
    );
  }

  readPickup(): void {
    const id = this.returnId();
    if (id === null || this.pickupBusy() || !this.can(RETURN_PERMISSIONS.show)) return;
    this.requestPickup(this.api.bostaPickup(id));
  }

  queuePickup(): void {
    const id = this.returnId();
    if (id === null || !this.canQueuePickup() || this.pickupBusy()) return;
    this.requestPickup(this.api.queueBostaPickup(id, formWriteOptions()));
  }

  recoverPickup(): void {
    const id = this.returnId();
    const revision = this.pickup()?.revision;
    if (id === null || revision === undefined || this.pickupBusy() ||
        !this.canRecoverPickup() || !this.pickupTrackingValid()) return;
    this.requestPickup(
      this.api.recoverBostaPickup(id, this.pickupTracking().trim(), revision, formWriteOptions()),
      true,
    );
  }

  readonly canWithdrawPickup = computed(() => this.pickup()?.can_withdraw === true && this.canManagePickup());
  readonly withdrawPickup = (): void => {
    const id = this.returnId();
    if (id === null || this.pickupBusy() || !this.canWithdrawPickup()) return;
    this.requestPickup(this.api.withdrawBostaPickup(id, formWriteOptions()));
  };

  private canManagePickup(): boolean {
    return this.can(RETURN_PERMISSIONS.update) &&
      this.permissions.has(this.session.tenantAdmin()?.role, 'shipping-labels.create');
  }

  private requestPickup(request: ReturnType<ReturnsApiService['bostaPickup']>, recovering = false): void {
    const version = ++this.pickupRequest;
    const tenantId = this.session.tenantAdmin()?.tenant_id;
    const current = () => version === this.pickupRequest &&
      tenantId === this.session.tenantAdmin()?.tenant_id;
    this.pickupError.set(null);
    this.pickupBusy.set(true);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (current()) this.pickupBusy.set(false);
      }),
    )
      .subscribe({
        next: (pickup) => {
          if (!current()) return;
          this.pickup.set(pickup ?? null);
          if (recovering) this.pickupTracking.set('');
        },
        error: (error: ApiError) => {
          if (!current()) return;
          this.pickupError.set(
            recovering && error.statusCode === 409
              ? 'returns.bostaPickup.recoveryConflict'
              : error.message || 'returns.bostaPickup.unavailable',
          );
        },
      });
  }

  private run(
    request: (id: number) => ReturnType<ReturnsApiService['approve']>,
    successKey: string,
  ): void {
    const id = this.returnId();
    if (id === null || this.busy()) {
      return;
    }

    this.actionError.set(null);
    this.busy.set(true);

    request(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          if (id !== this.returnId()) return;
          this.toast.success(successKey);
          if (updated) {
            this.receiptRequest = undefined;
            this.apply(updated);
          } else {
            this.load(id);
          }
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          if (id !== this.returnId()) return;
          if (!this.handleStepError(error, id)) {
            this.actionError.set(error.message || 'errors.generic');
          }
        },
      });
  }

  /**
   * A 503 here is the refund feature not being enabled for this store — store
   * credit without a wallet, for instance — and reads nothing like a validation
   * error, so it gets its own message.
   */
  private handleStepError(error: { statusCode: number; message?: string }, id: number): boolean {
    if (error.statusCode === 503) {
      this.actionError.set('returns.refund.errors.unavailable');
      this.toast.error('returns.refund.errors.unavailable');
      return true;
    }
    if (error.statusCode === 422) {
      this.toast.error(error.message || 'returns.transitions.illegal');
      this.load(id);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump between steps.
    if (this.orderReturn() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .show(id)
      .pipe(
        tap((record) => {
          if (id !== this.returnId()) return;
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.apply(record);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (id !== this.returnId()) return of(undefined);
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

  private apply(record: OrderReturn): void {
    this.orderReturn.set(record);
    const missingCandidate = this.missingParcelForm.controls.shipment_id.value;
    if (missingCandidate && !this.unreceivedShipments().some((shipment) => shipment.id === missingCandidate)) {
      this.missingParcelForm.reset();
    }
    const preferred = record.refund_method ?? record.requested_refund_method;
    this.refundForm.controls.method.setValue(preferred === ReturnRefundMethod.STORE_CREDIT
      ? preferred : ReturnRefundMethod.ORIGINAL_PAYMENT);
    if (record.status !== ReturnStatus.PENDING && record.status !== ReturnStatus.REJECTED) this.readPickup();
    this.notesForm.patchValue({ notes: record.notes ?? '' });
    this.notesForm.markAsPristine();
    this.buildInspectionForm(record);
  }

  /**
   * Seeds the inspection form from the return's lines.
   *
   * Quantity defaults to what the customer said they were sending, which is the
   * common case; the operator corrects it when the parcel disagrees.
   */
  private buildInspectionForm(record: OrderReturn): void {
    this.inspectionItems.clear();

    this.inspectionForm.controls.shipment_id.reset(null);
    for (const item of record.items ?? []) {
      const remaining = item.quantity_requested - (item.quantity_received ?? 0);
      if (remaining <= 0) continue;
      this.inspectionItems.push(
        this.fb.group({
          return_item_id: this.fb.control(item.id),
          max_quantity: this.fb.control(remaining),
          quantity_received: this.fb.control(0, [
            Validators.required,
            Validators.min(0),
            Validators.max(remaining),
            Validators.pattern(/^\d+$/),
          ]),
          condition: this.fb.control<ReturnItemCondition>(
            item.condition ?? ReturnItemConditionValues[0]!,
            Validators.required,
          ),
          restock: this.fb.control(item.restock === true || item.restock === 1),
        }) as InspectionGroup,
      );
    }

    this.inspectionForm.markAsPristine();
  }
}
