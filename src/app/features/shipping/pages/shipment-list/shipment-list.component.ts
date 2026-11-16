import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Shipment } from '@domain/models/shipping.model';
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
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { SHIPMENT_FILTER_SPEC, ShipmentFilters } from '../../models/shipping-filters.model';
import { ShippingApiService } from '../../services/shipping-api.service';
import {
  shipmentColumns,
  shipmentFilters,
  shipmentStatusLabels,
  shipmentStatusVariant,
} from '../shipping-views';

/**
 * Parcels in flight.
 *
 * **Read-and-annotate only.** A shipment is raised by the order flow, and this
 * guard exposes no create or delete — so there is no create button here and no
 * delete action, only a link through to the record where status, tracking and
 * timeline events are maintained.
 *
 * Also serves as an order's Shipments tab when `RELATED_LIST_SCOPE` supplies
 * `orderId`.
 */
@Component({
  selector: 'app-shipment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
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
  templateUrl: './shipment-list.component.html',
  styleUrl: './shipment-list.component.scss',
})
export class ShipmentListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<Shipment, ShipmentFilters>;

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

  readonly columns = translatedComputed(() => shipmentColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => shipmentFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly statusVariant = shipmentStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Shipment, ShipmentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: SHIPMENT_FILTER_SPEC,
        fetch: (query) => this.api.listShipments(query),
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

  detailLink(row: Shipment): (string | number)[] {
    return ['/shipments', row.id];
  }
}
