import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { GiftCardApprovalStatus } from '@domain/enums/gift-card-approval-status';
import { GiftCardStaffApproval } from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent, DataTablePageEvent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { GiftCardReasonDialogComponent, GiftCardReasonDialogData } from '../../gift-card-reason-dialog.component';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';

@Component({
  selector: 'app-gift-card-approvals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, TranslatePipe, HasPermissionDirective, ActionButtonComponent, DataTableCellDirective,
    DataTableComponent, EmptyStateComponent, EntityCardComponent, ErrorStateComponent, LoadingBlockComponent, MoneyPipe,
  ],
  templateUrl: './gift-card-approvals.component.html',
})
export class GiftCardApprovalsComponent {
  private readonly api = inject(GiftCardsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly currencies = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);

  readonly reviewPermission = GIFT_CARD_PERMISSIONS.review;
  readonly pending = GiftCardApprovalStatus.PENDING;
  readonly page = signal<Paginated<GiftCardStaffApproval> | undefined>(undefined);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private requestId = 0;
  private query = { page: 1, per_page: 15 };

  readonly isOwnRequest = (approval: GiftCardStaffApproval): boolean =>
    approval.requested_by_id === this.session.tenantAdmin()?.id;

  readonly currencyCode = (currencyId: number): string => this.currencies.codeFor(currencyId) ?? `#${currencyId}`;

  readonly columns = translatedComputed<readonly DataTableColumn<GiftCardStaffApproval>[]>(() => [
    { key: 'action', header: this.i18n.instant('giftCardApprovals.columns.action') },
    { key: 'status', header: this.i18n.instant('giftCardApprovals.columns.status') },
    { key: 'amount', header: this.i18n.instant('giftCardApprovals.columns.amount') },
    { key: 'reason', header: this.i18n.instant('giftCardApprovals.reason'), cell: (row) => row.reason },
    { key: 'review_reason', header: this.i18n.instant('giftCardApprovals.columns.review'), cell: (row) => row.review_reason ?? '—' },
    { key: 'created_at', header: this.i18n.instant('giftCardApprovals.columns.createdAt'), cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', '—') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
  ]);

  constructor() {
    this.reload();
  }

  loadPage(event: DataTablePageEvent): void {
    this.query = event;
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    const request = ++this.requestId;
    this.api.approvals(this.query.page, this.query.per_page)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => {
          if (request === this.requestId) {
            this.page.set(page);
            this.loading.set(false);
          }
        },
        error: (error: ApiError) => {
          if (request === this.requestId) {
            this.error.set(error.message || 'errors.generic');
            this.loading.set(false);
          }
        },
      });
  }

  review(approval: GiftCardStaffApproval, decision: 'approve' | 'reject'): void {
    this.dialog.open<GiftCardReasonDialogComponent, GiftCardReasonDialogData, string>(GiftCardReasonDialogComponent, {
      data: { title: `giftCardApprovals.${decision}`, confirmLabel: `giftCardApprovals.${decision}` },
      panelClass: 'app-dialog-panel',
    }).afterClosed().pipe(
      filter((reason): reason is string => typeof reason === 'string'),
      switchMap((reason) => this.api.review(approval.public_id, decision, reason)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.toast.success('giftCardApprovals.reviewed');
        this.reload();
      },
      error: (error: ApiError) => this.toast.error(error.message || 'errors.generic'),
    });
  }
}
