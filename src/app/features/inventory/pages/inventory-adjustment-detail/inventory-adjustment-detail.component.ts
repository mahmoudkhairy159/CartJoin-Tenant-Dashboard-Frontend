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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { InventoryAdjustment, InventoryAdjustmentItem } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabDescriptor,
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import { InventoryApiService } from '../../services/inventory-api.service';
import { LocationLookupService } from '../../services/location-lookup.service';
import { adjustmentNetChange, inventoryAdjustmentStatusVariant } from '../inventory-list-views';

/**
 * One adjustment and its lines.
 *
 * A read-only page with no actions, because the resource has none: no update,
 * no delete, no re-apply. The value it adds over the list row is the
 * before/after per line, which is the only place the effect on each variant is
 * visible.
 */
@Component({
  selector: 'app-inventory-adjustment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './inventory-adjustment-detail.component.html',
  styleUrl: './inventory-adjustment-detail.component.scss',
})
export class InventoryAdjustmentDetailComponent {
  private readonly api = inject(InventoryApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = INVENTORY_PERMISSIONS.adjustments;

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    { id: 'lines', labelKey: 'inventory.adjustments.detail.lines.title', icon: 'ri-file-list-3-line' },
  ];

  readonly status = signal<PageStatus>('loading');
  /**
   * A re-read of the adjustment already on screen dims the body instead of
   * replacing it with the loading block, so the lines stay readable.
   */
  readonly refreshing = signal(false);
  readonly loadError = signal('errors.generic');
  readonly adjustment = signal<InventoryAdjustment | null>(null);
  readonly adjustmentId = signal<number | null>(null);

  readonly statusVariant = inventoryAdjustmentStatusVariant;

  readonly dash = translatedComputed(() => this.i18n.instant('inventory.emptyValue'));

  readonly locationLabel = computed(() => {
    const record = this.adjustment();
    if (!record) {
      return this.dash();
    }
    return record.location_name || this.lookup.labelMap().get(record.location_id) || `${this.i18n.instant('relationships.location')} #${record.location_id}`;
  });

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(
      this.adjustment()?.created_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  readonly netChange = computed(() => {
    const record = this.adjustment();
    return record ? adjustmentNetChange(record) : 0;
  });

  readonly lines = computed(() => this.adjustment()?.items ?? []);

  readonly lineColumns = translatedComputed<readonly DataTableColumn<InventoryAdjustmentItem>[]>(
    () => [
      {
        reference: (line) => ({ type: 'product', id: line.product_id }),
        key: 'variant_id',
        cell: (line) => line.variant_sku || line.product_name || `${this.i18n.instant('relationships.variant')} #${line.variant_id}`,
        header: this.i18n.instant('inventory.adjustments.detail.lines.variant'),
      },
      {
        key: 'quantity_before',
        header: this.i18n.instant('inventory.adjustments.detail.lines.before'),
        cell: (line) => line.quantity_before,
        align: 'end',
      },
      {
        key: 'quantity_change',
        header: this.i18n.instant('inventory.adjustments.detail.lines.change'),
        align: 'end',
      },
      {
        key: 'quantity_after',
        header: this.i18n.instant('inventory.adjustments.detail.lines.after'),
        cell: (line) => line.quantity_after,
        align: 'end',
      },
    ],
  );

  /** The sign colours the whole row rather than one cell inside it. */
  readonly lineRowClass = (line: InventoryAdjustmentItem): string | null =>
    line.quantity_change < 0
      ? 'adjustment-detail__row--negative'
      : line.quantity_change > 0
        ? 'adjustment-detail__row--positive'
        : null;

  constructor() {
    this.lookup.ensureLoaded();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.adjustmentId.set(id);
      if (id === null) {
        this.refreshing.set(false);
        this.adjustment.set(null);
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.adjustmentId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/inventory/adjustments']);
  }

  private load(id: number): void {
    const isRefresh = this.adjustment()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.adjustment.set(null);
      this.status.set('loading');
    }

    this.api
      .showAdjustment(id)
      .pipe(
        tap((record) => {
          if (!record) {
            this.adjustment.set(null);
            this.status.set('not-found');
            return;
          }
          this.adjustment.set(record);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          // Another store's adjustment answers 404, the same as a missing one.
          if (error.statusCode === 404) {
            this.adjustment.set(null);
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.refreshing.set(false)),
      )
      .subscribe();
  }
}
