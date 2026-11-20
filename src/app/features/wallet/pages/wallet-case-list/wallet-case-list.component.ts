import { WalletRunsComponent } from './wallet-runs.component';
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
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { WalletReconciliationCase } from '@domain/models/wallet.model';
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
import {
  WALLET_CASE_FILTER_SPEC,
  WALLET_PAGE_SIZE_OPTIONS,
  WalletCaseFilters,
} from '../../models/wallet-filters.model';
import { WalletApiService } from '../../services/wallet-api.service';
import {
  caseColumns,
  caseFilters,
  caseStatusLabels,
  caseStatusVariant,
  caseTypeLabels,
  chipValue,
  severityLabels,
  severityVariant,
} from '../wallet-views';

/**
 * Reconciliation cases: balances that drifted from their ledger, stale holds,
 * capture mismatches and the rest of the ten case types the detector raises.
 *
 * **Cases are detected, never created here.** There is no create route on this
 * guard — the reconciliation job opens them and an operator resolves them.
 *
 * Three filters plus search, and no sorting: `listCases` reads `search`,
 * `status`, `severity` and `case_type` and nothing else. The filter class also
 * implements `walletAccountId`, but the controller does not forward it, so
 * there is no per-account view of cases.
 */
@Component({
  selector: 'app-wallet-case-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WalletRunsComponent,
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-case-list.component.html',
  styleUrl: './wallet-case-list.component.scss',
})
export class WalletCaseListComponent implements OnInit {
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<WalletReconciliationCase, WalletCaseFilters>;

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

  readonly pageSizeOptions = WALLET_PAGE_SIZE_OPTIONS;

  readonly columns = translatedComputed(() => caseColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => caseFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => caseStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => caseTypeLabels(this.i18n));
  readonly severityLabelMap = translatedComputed(() => severityLabels(this.i18n));
  readonly statusVariant = caseStatusVariant;
  readonly severityVariantOf = severityVariant;
  readonly chip = chipValue;

  ngOnInit(): void {
    this.list = new ListPageController<WalletReconciliationCase, WalletCaseFilters>(
      {
        filters: WALLET_CASE_FILTER_SPEC,
        fetch: (query) => this.api.listCases(query),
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

  detailLink(row: WalletReconciliationCase): (string | number)[] {
    return ['/wallet/reconciliation-cases', row.public_id];
  }
}
