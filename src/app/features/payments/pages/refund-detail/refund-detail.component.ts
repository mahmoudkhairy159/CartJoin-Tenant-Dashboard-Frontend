import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Refund, canSettleOrWithdraw } from '@domain/models/payment.model';
import { CREDIT_NOTE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { RECONCILIATION_PERMISSIONS } from '@features/marketplace-operations/reconciliation.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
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
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { REFUND_PERMISSIONS } from '../../payments.permissions';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  refundItemColumns,
  refundStatusLabels,
  refundStatusVariant,
} from '../payment-views';

/**
 * One refund leg.
 *
 * **Settling and withdrawing are only possible from `manual_pending`** — a leg
 * whose money has to be moved by hand and then confirmed. The service locks the
 * row and re-checks the status, so a leg the gateway settled in the meantime is
 * rejected rather than double-counted; this page offers the two actions from
 * that status alone for the same reason.
 *
 * The two are separate permission keys, so a role can confirm money that moved
 * without being able to abandon a refund that did not.
 */
@Component({
  selector: 'app-refund-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MoneyPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    DataTableComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './refund-detail.component.html',
  styleUrl: './refund-detail.component.scss',
})
export class RefundDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = REFUND_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly refund = signal<Refund | null>(null);
  readonly refundId = signal<number | null>(null);
  readonly busy = signal(false);
  /**
   * A refetch of a refund already on screen — after settling or withdrawing.
   * Kept apart from `status`, which would swap the whole page for a loading
   * block and throw the operator back to the top.
   */
  readonly refreshing = signal(false);
  readonly actionError = signal<string | null>(null);
  /** Which of the two forms is open, if either. */
  readonly openAction = signal<'settle' | 'withdraw' | null>(null);

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly itemColumns = translatedComputed(() => refundItemColumns(this.i18n, this.locale));
  readonly dash = translatedComputed(() => this.i18n.instant('payments.emptyValue'));
  readonly statusVariant = refundStatusVariant;

  readonly items = computed(() => this.refund()?.items ?? []);
  readonly history = computed(() => [...(this.refund()?.status_history ?? [])].reverse());
  readonly canReadReconciliation = computed(() =>
    this.permissions.has(
      this.session.tenantAdmin()?.role,
      RECONCILIATION_PERMISSIONS['refund-reconciliation'].show,
    ),
  );
  readonly canReadCreditNotes = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, CREDIT_NOTE_PERMISSIONS.show),
  );

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    ...(this.items().length > 0
      ? [{ id: 'items', labelKey: 'refunds.detail.items', icon: 'ri-shopping-bag-3-line' }]
      : []),
    { id: 'settlement', labelKey: 'refunds.detail.settlement', icon: 'ri-tools-line' },
  ]);

  /** Both actions require `manual_pending`; each also needs its own key. */
  private readonly isManualPending = computed(() =>
    canSettleOrWithdraw(this.refund()?.status ?? null),
  );

  readonly canSettle = computed(
    () =>
      this.isManualPending() &&
      this.permissions.has(this.session.tenantAdmin()?.role, REFUND_PERMISSIONS.settle),
  );

  readonly canWithdraw = computed(
    () =>
      this.isManualPending() &&
      this.permissions.has(this.session.tenantAdmin()?.role, REFUND_PERMISSIONS.withdraw),
  );

  readonly settleForm = this.fb.group({
    comment: this.fb.control<string>('', Validators.maxLength(1000)),
  });

  readonly withdrawForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.refundId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.refundId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/refunds']);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  statusText(status: number | null): string {
    return status === null ? this.dash() : (this.statusLabels()[status] ?? this.dash());
  }

  open(action: 'settle' | 'withdraw'): void {
    this.openAction.set(action);
    this.actionError.set(null);
  }

  cancel(): void {
    this.openAction.set(null);
    this.actionError.set(null);
  }

  settle(): void {
    const id = this.refundId();
    if (id === null || this.busy()) {
      return;
    }

    this.run(
      this.api.settleRefund(
        id,
        { comment: this.settleForm.getRawValue().comment || null },
        formWriteOptions(),
      ),
      'refunds.settle.success',
      id,
    );
  }

  withdraw(): void {
    const id = this.refundId();
    if (id === null || this.busy()) {
      return;
    }

    this.withdrawForm.markAllAsTouched();
    if (this.withdrawForm.invalid) {
      this.actionError.set('refunds.withdraw.errors.reasonRequired');
      return;
    }

    this.run(
      this.api.withdrawRefund(
        id,
        { reason: this.withdrawForm.getRawValue().reason },
        formWriteOptions(),
      ),
      'refunds.withdraw.success',
      id,
    );
  }

  private run(
    request: ReturnType<PaymentsApiService['settleRefund']>,
    successKey: string,
    id: number,
  ): void {
    this.actionError.set(null);
    this.busy.set(true);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.openAction.set(null);
        this.toast.success(successKey);
        this.load(id);
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        // A 422 here means the leg moved underneath the page — the gateway
        // settled it, or another operator got there first. Reloading shows
        // what the state actually is now.
        if (error.statusCode === 422) {
          this.toast.error(error.message || 'refunds.errors.noLongerPending');
          this.load(id);
          return;
        }
        this.actionError.set(error.message || 'errors.generic');
      },
    });
  }

  private load(id: number): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.refund() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .showRefund(id)
      .pipe(
        tap((record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.refund.set(record);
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
