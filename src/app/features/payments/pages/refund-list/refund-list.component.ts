import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Refund, canSettleOrWithdraw, canVerifyRefund } from '@domain/models/payment.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { REFUND_FILTER_SPEC, RefundFilters } from '../../models/payment-filters.model';
import { REFUND_PERMISSIONS } from '../../payments.permissions';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  SettleRefundDialogComponent,
  SettleRefundDialogData,
} from '../refund-detail/settle-refund-dialog.component';
import {
  refundColumns,
  refundFilters,
  refundStatusLabels,
  refundStatusVariant,
} from '../payment-views';

/**
 * Money going back.
 *
 * Each row is one **leg**: a refund request against an order can split across
 * several payments, and each source is settled separately. That is why the list
 * is keyed by order rather than by request.
 *
 * The rows carry the two operator actions the resource offers: a
 * `manual_pending` leg can be **settled** (dialog: reference + optional proof),
 * and a `pending` online leg can be **verified with the gateway**. Both are
 * gated on `refunds.settle`.
 *
 * There is no create button here — a refund is raised against an order, so it
 * starts from the order.
 */
@Component({
  selector: 'app-refund-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './refund-list.component.html',
  styleUrl: './refund-list.component.scss',
})
export class RefundListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  private list!: ListPageController<Refund, RefundFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() =>
    refundColumns(this.i18n, this.locale, (row) => this.currencyCode(row)),
  );
  readonly filterDefinitions = translatedComputed(() => refundFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('payments.emptyValue'));
  readonly statusVariant = refundStatusVariant;
  readonly permissionsMap = REFUND_PERMISSIONS;

  readonly busyId = signal<number | null>(null);

  /** Whether this operator may settle or verify at all. */
  private readonly maySettle = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, REFUND_PERMISSIONS.settle),
  );

  currencyCode(row: Refund): string | undefined {
    return this.currencyLookup.codeFor(row.currency_id);
  }

  settleable(row: Refund): boolean {
    return this.maySettle() && canSettleOrWithdraw(row.status);
  }

  verifiable(row: Refund): boolean {
    return this.maySettle() && canVerifyRefund(row);
  }

  ngOnInit(): void {
    this.list = new ListPageController<Refund, RefundFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: REFUND_FILTER_SPEC,
        fetch: (query) => this.api.listRefunds(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: Refund): (string | number)[] {
    return ['/refunds', row.id];
  }

  /** Same dialog the detail page opens; a close of `true` re-reads the list. */
  openSettleDialog(row: Refund): void {
    if (this.busyId() !== null) {
      return;
    }
    this.dialog
      .open<SettleRefundDialogComponent, SettleRefundDialogData, boolean>(
        SettleRefundDialogComponent,
        { data: { refund: row }, panelClass: 'app-dialog-panel' },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((settled) => {
        if (settled) {
          this.list.reload();
        }
      });
  }

  /** Asks the gateway to re-check the leg, then repaints the row from the answer. */
  verify(row: Refund): void {
    if (this.busyId() !== null || !this.verifiable(row)) {
      return;
    }
    this.busyId.set(row.id);
    this.api
      .verifyRefund(row.id, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.toast.success('refunds.verify.success');
          this.list.reload();
        },
        error: (error: ApiError) => {
          this.busyId.set(null);
          // The leg moved past `pending` meanwhile; refresh to show reality.
          if (error.statusCode === 422) {
            this.toast.error(error.message || 'refunds.errors.noLongerPending');
            this.list.reload();
            return;
          }
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }
}
