import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, finalize, of, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ToastService } from '@core/notifications/toast.service';
import { Paginated } from '@core/models/paginated.model';
import { CouponBatch } from '@domain/models/coupon.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent, DataTablePageEvent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { downloadBlob } from '@shared/utils/download-blob';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import { CouponsApiService } from '../../services/coupons-api.service';

@Component({
  selector: 'app-coupon-batches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule, RouterLink, TranslatePipe, HasPermissionDirective, PlanActionStatusComponent,
    DataTableCellDirective, DataTableComponent, EmptyStateComponent, EntityCardComponent,
    ErrorStateComponent, LoadingBlockComponent,
  ],
  templateUrl: './coupon-batches.component.html',
})
export class CouponBatchesComponent {
  private readonly api = inject(CouponsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly pages = new Subject<DataTablePageEvent>();
  private currentPage: DataTablePageEvent = { page: 1, per_page: 15 };

  readonly access = inject(TenantFeatureAccessStore);
  readonly permissions = COUPON_PERMISSIONS;
  readonly page = signal<Paginated<CouponBatch> | undefined>(undefined);
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly downloading = signal<number | null>(null);

  readonly columns = translatedComputed<readonly DataTableColumn<CouponBatch>[]>(() => [
    { key: 'name', header: this.i18n.instant('coupons.batches.name') },
    { key: 'quantity', header: this.i18n.instant('coupons.batches.quantity'), align: 'end' },
    { key: 'created_at', header: this.i18n.instant('coupons.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', '—') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
  ]);

  constructor() {
    this.pages.pipe(
      switchMap(({ page, per_page }) => this.api.listBatches(page, per_page).pipe(catchError(() => of(undefined)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      this.page.set(page);
      this.status.set(page ? 'ready' : 'error');
    });
    this.load();
  }

  load(event = this.currentPage): void {
    this.currentPage = event;
    this.status.set('loading');
    this.pages.next(event);
  }

  download(batch: CouponBatch): void {
    this.downloading.set(batch.id);
    this.api.exportBatch(batch.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.downloading.set(null)),
    ).subscribe({
      next: (file) => downloadBlob(file, 'coupon-batch-' + batch.id + '.csv'),
      error: () => this.toast.error('coupons.batches.downloadFailed'),
    });
  }
}
