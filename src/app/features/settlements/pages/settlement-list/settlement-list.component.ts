import { FinanceStatementApi } from '@core/api/finance-statement-api.service';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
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
import { EMPTY, Subject, catchError, exhaustMap, of, switchMap, take, takeWhile, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors } from '@angular/forms';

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
import { SettlementGenerationRun, SettlementsApiService } from '../../services/settlements-api.service';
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
 * The selected dates are exact UTC boundaries, with the end excluded.
 * Only elapsed windows can close; generation does not snap dates to a cadence.
 *
 * The statement is prepared in the background and downloaded here when ready.
 */
@Component({
  selector: 'app-settlement-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ExportButtonComponent,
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
  readonly generationRun = signal<SettlementGenerationRun | null>(null);
  readonly generationStatusError = signal(false);
  private readonly generationRefresh = new Subject<number>();

  readonly generateLatestEnd = signal(utcDay());
  private readonly defaultWindow = previousClosedMonth();

  readonly generateForm = this.fb.group(
    {
      vendor_id: this.fb.control<number | null>(null, Validators.required),
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: [this.defaultWindow.from, Validators.required],
      to: [this.defaultWindow.to, Validators.required],
    },
    { validators: [dateRangeValidator('from', 'to'), closedWindowValidator] },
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

  readonly statementExport = inject(FinanceStatementApi).source(
    'settlements',
    () => {
      const { vendor_id, currency_id, from, to } = this.exportForm.getRawValue();
      return { vendor_id: vendor_id!, currency_id: currency_id!, from, to };
    },
    formWriteOptions().context,
  );

  ngOnInit(): void {
    this.generationRefresh.pipe(
      switchMap((id) => timer(0, 2000).pipe(
        exhaustMap(() => this.api.generationRun(id).pipe(catchError(() => of(undefined)))),
        takeWhile((run) => run?.status === 'queued', true),
        take(60),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((run) => {
      this.generationStatusError.set(!run);
      if (run) this.applyGenerationRun(run);
    });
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
    this.generateLatestEnd.set(utcDay());
    this.generateForm.updateValueAndValidity();
    this.generateOpen.update((open) => !open);

  }

  toggleExport(): void {
    this.exportOpen.update((open) => !open);
  }

  generateMinimumEnd(): string | null {
    const from = this.generateForm.controls.from.value;
    return validDay(from) ? shiftDay(from, 1) : null;
  }

  generateMaximumStart(): string {
    const to = this.generateForm.controls.to.value;
    const end = validDay(to) && to <= this.generateLatestEnd() ? to : this.generateLatestEnd();
    return shiftDay(end, -1);
  }

  confirmGenerate(): void {
    this.generateLatestEnd.set(utcDay());
    this.generateForm.updateValueAndValidity();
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
      () => {
        // The confirmation can remain open across a clock correction or form edit.
        // Recheck the frozen submitted window, without substituting a different one.
        if (!validClosedWindow(raw.from, raw.to)) {
          this.generateLatestEnd.set(utcDay());
          this.generateForm.setErrors({ ...this.generateForm.errors, elapsedWindow: true });
          return EMPTY;
        }
        return this.api.queueGeneration(
          {
            vendor_id: raw.vendor_id as number,
            currency_id: raw.currency_id as number,
            from: raw.from,
            to: raw.to,
          },
          formWriteOptions(),
        );
      },
      {
        success: 'settlements.generate.queued',
        onSuccess: (run) => {
          if (!run) return;
          this.applyGenerationRun(run);
          if (run.status === 'queued') this.refreshGenerationRun();
        },
      },
    );
  }

  refreshGenerationRun(): void {
    const run = this.generationRun();
    if (run) {
      this.generationStatusError.set(false);
      this.generationRefresh.next(run.id);
    }
  }

  private applyGenerationRun(run: SettlementGenerationRun): void {
    this.generationRun.set(run);
    if (run.status === 'completed') this.list.retry();
  }
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}
function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function shiftDay(day: string, amount: number): string {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function previousClosedMonth(): { from: string; to: string } {
  const now = new Date(),
    year = now.getUTCFullYear(),
    month = now.getUTCMonth();
  return {
    from: new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10),
    to: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
  };
}
function validClosedWindow(from: string, to: string): boolean {
  return validDay(from) && validDay(to) && from < to && to <= utcDay();
}
function closedWindowValidator(control: AbstractControl): ValidationErrors | null {
  const from = control.get('from')?.value,
    to = control.get('to')?.value;
  if (!from || !to) return null;
  return validClosedWindow(from, to) ? null : { elapsedWindow: true };
}
