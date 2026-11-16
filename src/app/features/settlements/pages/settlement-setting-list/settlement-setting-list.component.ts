import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SettlementSetting } from '@domain/models/settlement.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { ListPageController } from '@shared/utils/list-page';
import {
  SETTLEMENT_PAGE_SIZE_OPTIONS,
  SETTLEMENT_SETTING_FILTER_SPEC,
  SettlementSettingFilters,
} from '../../models/settlement-filters.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SETTLEMENT_SETTING_PERMISSIONS } from '../../settlements.permissions';
import { cadenceLabels, settingColumns, settingFilters } from '../settlement-views';

/**
 * The settlement schedule for each vendor: how often statements close, how
 * long the payout waits afterwards, and the floor below which nothing is paid.
 *
 * ⚠️ **A setting is addressed by vendor id**, not by its own row id — the read
 * route is `/settlement-settings/{vendorId}` — and there is no create or
 * delete: the single `PUT` is an upsert keyed on `vendor_id`. So the "add"
 * action opens the same form as an edit, and the form asks which vendor.
 */
@Component({
  selector: 'app-settlement-setting-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-setting-list.component.html',
  styleUrl: './settlement-setting-list.component.scss',
})
export class SettlementSettingListComponent implements OnInit {
  private readonly api = inject(SettlementsApiService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissions = SETTLEMENT_SETTING_PERMISSIONS;
  readonly pageSizeOptions = SETTLEMENT_PAGE_SIZE_OPTIONS;

  /** The toolbar's create control, mirrored into the empty state only when it is granted. */
  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.update)
      ? this.i18n.instant('settlements.settings.actions.create')
      : null,
  );

  private list!: ListPageController<SettlementSetting, SettlementSettingFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  private readonly currencyCode = (id: number): string =>
    this.currencyLookup.codeFor(id) ?? `#${id}`;

  readonly columns = translatedComputed(() => settingColumns(this.i18n, this.currencyCode));
  readonly filterDefinitions = translatedComputed(() => settingFilters(this.i18n));
  readonly cadenceLabelMap = translatedComputed(() => cadenceLabels(this.i18n));
  readonly enabledLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  ngOnInit(): void {
    this.list = new ListPageController<SettlementSetting, SettlementSettingFilters>(
      {
        filters: SETTLEMENT_SETTING_FILTER_SPEC,
        fetch: (query) => this.api.listSettings(query),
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

  /** The upsert form with no vendor preselected. */
  create(): void {
    void this.router.navigate(['/settlement-settings/new']);
  }

  /** Keyed by **vendor** id — the row's own id is never a path segment. */
  editLink(row: SettlementSetting): (string | number)[] {
    return ['/settlement-settings', row.vendor_id];
  }

  currencyText(id: number): string {
    return this.currencyCode(id);
  }
}
