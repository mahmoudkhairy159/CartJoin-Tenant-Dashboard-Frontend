import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { ActivatedRoute } from '@angular/router';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { CurrencyListItem } from '@domain/models/currency.model';
import { CountryListItem } from '@domain/models/geo.model';
import {
  ReferenceColor,
  ReferenceConfigRow,
  ReferenceTag,
  flattenConfigs,
} from '@domain/models/reference-data.model';
import { CURRENCY_PERMISSIONS } from '@features/currencies/currencies.permissions';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { CountriesApiService } from '@features/geo/services/countries-api.service';
import {
  ImportTemplate,
  ImportTemplatesApiService,
} from '@features/import-templates/services/import-templates-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { PageStatus } from '@shared/utils/page-status';
import { REFERENCE_DATA_PERMISSIONS } from '../../reference-data.permissions';
import { ReferenceDataApiService } from '../../services/reference-data-api.service';

/** Each tab loads on first open and keeps what it fetched. */
type TabId = 'currencies' | 'colors' | 'tags' | 'templates' | 'configs' | 'geography';

/**
 * The platform reference data a store reads but does not own.
 *
 * Six tabs, **each gated on its own key** rather than the page being gated on
 * one of them: the keys come from four different modules and a role may hold
 * some and not others. A tab an operator cannot read is not rendered at all.
 *
 * Two of those gates are unusual, and both are recorded where they are decided:
 *
 * - **Currencies** are behind `currencies.show`, which the controller enforces
 *   but the module never catalogues — so in practice only an ALL role sees that
 *   tab (`@features/currencies/currencies.permissions`).
 * - **Geography** is behind nothing: the three `area.*.show` keys exist but
 *   `GeoReadController` enforces none of them, so the tab is always available
 *   (`@features/geo/geo.permissions`).
 *
 * Everything here is read-only — there is no create, update or delete for any
 * of it on this guard — so the screen carries no write controls beyond the
 * template download.
 *
 * ⚠️ **A template download cannot be a link.** `download_url` on an import
 * template is the backend's own `route()` URL, but the route sits behind
 * `auth:tenant-api`: a plain anchor sends no bearer token and comes back 401.
 * It is fetched as a blob and saved here instead.
 */
@Component({
  selector: 'app-reference-data',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    PaginatorComponent,
    StatusChipComponent,
  ],
  templateUrl: './reference-data.component.html',
  styleUrl: './reference-data.component.scss',
})
export class ReferenceDataComponent {
  private readonly api = inject(ReferenceDataApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly countriesApi = inject(CountriesApiService);
  private readonly templatesApi = inject(ImportTemplatesApiService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  readonly permissions = REFERENCE_DATA_PERMISSIONS;

  readonly currencies = signal<Paginated<CurrencyListItem> | null>(null);
  readonly colors = signal<Paginated<ReferenceColor> | null>(null);
  readonly tags = signal<Paginated<ReferenceTag> | null>(null);
  readonly countries = signal<Paginated<CountryListItem> | null>(null);
  readonly templates = signal<readonly ImportTemplate[] | null>(null);
  readonly configs = signal<readonly ReferenceConfigRow[] | null>(null);

  readonly tabStatus = signal<Record<TabId, PageStatus>>({
    currencies: 'loading',
    colors: 'loading',
    tags: 'loading',
    templates: 'loading',
    configs: 'loading',
    geography: 'loading',
  });

  readonly downloadingKey = signal<string | null>(null);
  private readonly loaded = new Set<TabId>();

  readonly dash = translatedComputed(() => this.i18n.instant('referenceData.emptyValue'));
  readonly activeLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('status.inactive'),
    1: this.i18n.instant('status.active'),
  }));

  /**
   * The two record lists render through the shared table, which owns the pager
   * and the sub-767px collapse into stacked cards. Neither is sortable: the two
   * endpoints take a page and nothing else.
   */
  readonly currencyColumns = translatedComputed<readonly DataTableColumn<CurrencyListItem>[]>(
    () => [
      { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
      { key: 'code', header: this.i18n.instant('referenceData.columns.code') },
      { key: 'name', header: this.i18n.instant('referenceData.columns.name') },
      { key: 'symbol', header: this.i18n.instant('referenceData.columns.symbol') },
      { key: 'is_active', header: this.i18n.instant('referenceData.columns.status') },
    ],
  );

  readonly countryColumns = translatedComputed<readonly DataTableColumn<CountryListItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'code', header: this.i18n.instant('referenceData.columns.code') },
    { key: 'name', header: this.i18n.instant('referenceData.columns.name') },
    { key: 'phone_code', header: this.i18n.instant('referenceData.columns.phoneCode') },
    { key: 'timezone', header: this.i18n.instant('referenceData.columns.timezone') },
  ]);

  /**
   * Every tab, each carrying the key that gates it.
   *
   * `app-detail-tabs` filters by `permission` itself, so a tab the role cannot
   * read is never rendered — and the keys come from four different modules, so
   * holding one and not another is normal rather than exceptional.
   */
  readonly tabs: readonly DetailTabDescriptor[] = [
    // Enforced but uncatalogued, so this is an ALL-role tab in practice.
    {
      id: 'currencies',
      labelKey: 'referenceData.tabs.currencies',
      icon: 'ri-money-dollar-circle-line',
      permission: CURRENCY_PERMISSIONS.show,
    },
    {
      id: 'colors',
      labelKey: 'referenceData.tabs.colors',
      icon: 'ri-palette-line',
      permission: REFERENCE_DATA_PERMISSIONS.colors,
    },
    {
      id: 'tags',
      labelKey: 'referenceData.tabs.tags',
      icon: 'ri-price-tag-3-line',
      permission: REFERENCE_DATA_PERMISSIONS.tags,
    },
    {
      id: 'templates',
      labelKey: 'referenceData.tabs.templates',
      icon: 'ri-file-excel-2-line',
      permission: REFERENCE_DATA_PERMISSIONS.templates,
    },
    {
      id: 'configs',
      labelKey: 'referenceData.tabs.configs',
      icon: 'ri-settings-5-line',
      permission: REFERENCE_DATA_PERMISSIONS.configs,
    },
    // Never gated: the three area keys exist but are not enforced.
    { id: 'geography', labelKey: 'referenceData.tabs.geography', icon: 'ri-earth-line' },
  ];

  constructor() {
    // `app-detail-tabs` keeps the open tab in `?tab=`, so that is the signal
    // for which data to fetch. Following it here means one request per tab the
    // operator actually opens, instead of six on load.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.openTab(params.get('tab') ?? this.firstVisibleTab());
    });
  }

  /** The tab `app-detail-tabs` falls back to when the query param is absent. */
  private firstVisibleTab(): TabId {
    const role = this.session.tenantAdmin()?.role ?? null;
    const visible = this.tabs.find(
      (tab) => !tab.permission || this.permissionService.has(role, tab.permission),
    );

    return (visible?.id ?? 'geography') as TabId;
  }

  statusOf(tab: TabId): PageStatus {
    return this.tabStatus()[tab];
  }

  /** Loads a tab the first time it is opened, and not again. */
  private openTab(tab: string): void {
    const role = this.session.tenantAdmin()?.role ?? null;
    const requested = this.tabs.find((candidate) => candidate.id === tab);
    const id: TabId = requested &&
      (!requested.permission || this.permissionService.has(role, requested.permission))
        ? requested.id as TabId
        : this.firstVisibleTab();
    if (this.loaded.has(id)) {
      return;
    }
    this.loaded.add(id);
    this.load(id);
  }

  load(tab: TabId, page = 1): void {
    this.setStatus(tab, 'loading');

    switch (tab) {
      case 'currencies':
        this.currenciesApi
          .listRecords({ page })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.currencies.set(result ?? null);
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;

      case 'colors':
        this.api
          .colors({ page })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.colors.set(result ?? null);
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;

      case 'tags':
        this.api
          .tags({ page })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.tags.set(result ?? null);
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;

      case 'templates':
        this.templatesApi
          .all()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.templates.set(result ?? []);
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;

      case 'configs':
        this.api
          .configs()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (payload) => {
              this.configs.set(flattenConfigs(payload));
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;

      case 'geography':
        this.countriesApi
          .listRecords({ page })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (result) => {
              this.countries.set(result ?? null);
              this.setStatus(tab, 'ready');
            },
            error: () => this.setStatus(tab, 'error'),
          });
        return;
    }
  }

  /**
   * Fetches the spreadsheet with the bearer token and saves it.
   *
   * A 404 here is a **deployment gap**, not a bad request: the route answers it
   * both for an unknown key and for a key whose file is missing from
   * `public/import-templates/`.
   */
  download(template: ImportTemplate): void {
    if (this.downloadingKey() !== null) {
      return;
    }

    this.downloadingKey.set(template.key);
    this.templatesApi
      .download(template.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloadingKey.set(null);
          downloadBlob(blob, template.filename || `${template.key}.xlsx`, this.document);
        },
        error: (error: ApiError) => {
          this.downloadingKey.set(null);
          this.toast.error(
            error.statusCode === 404 ? 'referenceData.templates.missing' : error.message,
          );
        },
      });
  }

  private setStatus(tab: TabId, status: PageStatus): void {
    this.tabStatus.update((current) => ({ ...current, [tab]: status }));
  }
}
