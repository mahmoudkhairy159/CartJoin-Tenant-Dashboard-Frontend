import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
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
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Settlement } from '@domain/models/settlement.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import {
  SETTLEMENT_FILTER_SPEC,
  SETTLEMENT_PAGE_SIZE_OPTIONS,
  SettlementFilters,
} from '../../models/settlement-filters.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import {
  settlementColumns,
  settlementFilters,
  settlementStatusLabels,
  settlementStatusVariant,
} from '../settlement-views';

/**
 * Vendor statements, and the two things that create or extract them.
 *
 * **Generating may produce nothing.** When the requested window holds no
 * activity the API answers 200 with a message and no statement — so the
 * confirmation reports that outcome rather than treating it as a failure.
 *
 * **The window is a hint**: `resolvePeriodForWindow` snaps it to the vendor's
 * configured cadence before generating, which is why the settings screen
 * matters more than the dates typed here.
 *
 * ⚠️ **The export does not arrive here** — it queues a job and answers 202
 * with a message, with no status route and no download.
 */
@Component({
  selector: 'app-settlement-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    DateRangeComponent,
    MoneyPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DateFieldComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-list.component.html',
  styleUrl: './settlement-list.component.scss',
})
export class SettlementListComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettlementsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly confirm = createConfirmAction();

  readonly permissions = SETTLEMENT_PERMISSIONS;
  readonly pageSizeOptions = SETTLEMENT_PAGE_SIZE_OPTIONS;

  /** The toolbar's create control, mirrored into the empty state only when it is granted. */
  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create)
      ? this.i18n.instant('settlements.generate.action')
      : null,
  );

  private list!: ListPageController<Settlement, SettlementFilters>;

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

  readonly vendorSource: EntitySelectSource = this.vendors.pickerSource;

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly columns = translatedComputed(() =>
    settlementColumns(this.i18n, this.locale, this.currencyCode),
  );
  readonly statusLabels = translatedComputed(() => settlementStatusLabels(this.i18n));
  readonly statusVariant = settlementStatusVariant;

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    ...settlementFilters(this.i18n),
    {
      kind: 'entity',
      key: 'vendorId',
      label: this.i18n.instant('settlements.filters.vendor'),
      source: this.vendorSource,
      placeholder: this.i18n.instant('filters.selectPlaceholder'),
    },
  ]);

  readonly generateOpen = signal(false);
  readonly exportOpen = signal(false);
  /** What the last generate produced: a statement, or nothing at all. */
  readonly generateOutcome = signal<'created' | 'no-activity' | null>(null);

  readonly generateForm = this.fb.group(
    {
      vendor_id: this.fb.control<number | null>(null, Validators.required),
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: ['', Validators.required],
      to: ['', Validators.required],
    },
    { validators: dateRangeValidator('from', 'to') },
  );

  readonly exportForm = this.fb.group(
    {
      vendor_id: this.fb.control<number | null>(null, Validators.required),
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: ['', Validators.required],
      to: ['', Validators.required],
    },
    { validators: dateRangeValidator('from', 'to') },
  );

  ngOnInit(): void {
    this.list = new ListPageController<Settlement, SettlementFilters>(
      {
        filters: SETTLEMENT_FILTER_SPEC,
        fetch: (query) => this.api.listSettlements(query),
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

  detailLink(row: Settlement): (string | number)[] {
    return ['/settlements', row.id];
  }

  currencyText(id: number): string {
    return this.currencyCode(id);
  }

  toggleGenerate(): void {
    this.generateOpen.update((open) => !open);
    this.generateOutcome.set(null);
  }

  toggleExport(): void {
    this.exportOpen.update((open) => !open);
  }

  confirmGenerate(): void {
    this.generateForm.markAllAsTouched();
    if (this.generateForm.invalid) {
      return;
    }

    const raw = this.generateForm.getRawValue();

    this.confirm.run(
      {
        title: 'settlements.generate.title',
        body: 'settlements.generate.prompt',
        confirmLabel: 'settlements.generate.confirm',
        destructive: false,
      },
      () =>
        this.api.generateSettlement(
          {
            vendor_id: raw.vendor_id as number,
            currency_id: raw.currency_id as number,
            from: raw.from,
            to: raw.to,
          },
          formWriteOptions(),
        ),
      {
        success: 'settlements.generate.success',
        onSuccess: (settlement) => {
          // No statement means the window held no activity — a real answer,
          // not a failure, and the only way to tell is the absent payload.
          this.generateOutcome.set(settlement ? 'created' : 'no-activity');
          this.list.retry();
        },
      },
    );
  }

  confirmExport(): void {
    this.exportForm.markAllAsTouched();
    if (this.exportForm.invalid) {
      return;
    }

    const raw = this.exportForm.getRawValue();

    this.confirm.run(
      {
        title: 'settlements.export.title',
        body: 'settlements.export.prompt',
        confirmLabel: 'settlements.export.confirm',
        destructive: false,
      },
      () =>
        this.api.startSettlementExport(
          {
            vendor_id: raw.vendor_id as number,
            currency_id: raw.currency_id as number,
            from: raw.from,
            to: raw.to,
          },
          formWriteOptions(),
        ),
      { success: 'settlements.export.queued' },
    );
  }
}
