import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { AuditLog, classBasename } from '@domain/models/audit-log.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { downloadBlob } from '@shared/utils/download-blob';
import {
  MORPH_ACTOR_CLASSES,
  MORPH_ACTOR_KINDS,
  auditSubjectEntityType,
  morphActorEntityType,
  morphActorKind,
} from '@shared/utils/morph-actor';
import { toCsvBlob } from '@shared/utils/to-csv';
import {
  AUDIT_LOG_COMMON_EVENTS,
  AUDIT_LOG_FILTER_SPEC,
  AuditLogFilters,
} from '../../models/audit-log-filters.model';
import { AUDIT_LOG_PERMISSIONS } from '../../audit-logs.permissions';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import { auditActorLabel, auditEventVariant, auditSubjectLabel } from '../audit-log-views';

/**
 * The tenant's audit trail.
 *
 * **Read-only, by design**: the log is written by the backend and no guard
 * exposes a write, so there is no create, edit or delete control anywhere.
 *
 * ⚠️ **The export is a bulk JSON read, not a file.**
 * `GET /audit-logs/export` answers up to 10 000 resource rows in the ordinary
 * envelope — no `Content-Disposition`, no job to poll — so the shared
 * `export-button` cannot drive it. This screen fetches the rows and converts
 * them to CSV itself, which is why the control is a plain button rather than
 * the usual export component.
 *
 * Neither actor is resolved by the API: `causer_type` and `subject_type` are
 * raw class names with bare ids, so the columns show a kind and an id and
 * never claim a name.
 */
@Component({
  selector: 'app-audit-log-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
  ],
  templateUrl: './audit-log-list.component.html',
  styleUrl: './audit-log-list.component.scss',
})
export class AuditLogListComponent implements OnInit {
  private readonly api = inject(AuditLogsApiService);
  readonly auditQueuePermission = 'reports.export' as const;
  readonly auditQueueBusy = signal(false);
  readonly auditQueueStatus = signal<'queued' | 'error' | null>(null);

  queueAuditExport(from: string, to: string, tenantId?: string): void {
    const query = this.filterQuery();
    const params: Record<string, string | number> = { from, to };
    if (tenantId) params['tenantId'] = tenantId;
    for (const key of ['event', 'subjectType', 'subjectId', 'causerType', 'causerId']) {
      const value = query[key];
      if (typeof value === 'string' || typeof value === 'number') params[key] = value;
    }
    this.auditQueueBusy.set(true);
    this.auditQueueStatus.set(null);
    this.api.queueExport(params).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.auditQueueBusy.set(false)),
    ).subscribe({
      next: (result) => this.auditQueueStatus.set(result?.job_id ? 'queued' : 'error'),
      error: () => this.auditQueueStatus.set('error'),
    });
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);

  readonly permissions = AUDIT_LOG_PERMISSIONS;
  readonly eventVariant = auditEventVariant;
  readonly exporting = signal(false);

  private list!: ListPageController<AuditLog, AuditLogFilters>;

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

  readonly dash = translatedComputed(() => this.i18n.instant('auditLogs.emptyValue'));

  readonly columns = translatedComputed<readonly DataTableColumn<AuditLog>[]>(() => {
    const dash = this.i18n.instant('auditLogs.emptyValue');

    return [
      {
        key: 'created_at',
        header: this.i18n.instant('auditLogs.columns.when'),
        cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', dash),
      },
      {
        key: 'description',
        header: this.i18n.instant('auditLogs.columns.description'),
        cell: (row) => row.description ?? dash,
      },
      { key: 'event', header: this.i18n.instant('auditLogs.columns.event') },
      {
        key: 'subject_type',
        header: this.i18n.instant('auditLogs.columns.subject'),
        cell: (row) => auditSubjectLabel(row, this.i18n),
        // The audited record itself, when it is a model this surface can open.
        // An unaudited or route-less class resolves to null and stays text.
        reference: (row) => {
          const type = auditSubjectEntityType(row.subject_type);
          return { type: type ?? 'order', id: type ? row.subject_id : null };
        },
      },
      {
        key: 'causer_type',
        header: this.i18n.instant('auditLogs.columns.causer'),
        cell: (row) => auditActorLabel(row.causer_type, row.causer_id, this.i18n),
        // Only a tenant admin has a page here; a platform admin, vendor admin
        // or customer is a real causer with no tenant-side destination.
        reference: (row) => {
          const type = morphActorEntityType(morphActorKind(row.causer_type));
          return { type: type ?? 'tenant-admin', id: type ? row.causer_id : null };
        },
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      // Free text in the column, so these are the common three rather than an
      // exhaustive set — a custom log may carry anything.
      key: 'event',
      label: this.i18n.instant('auditLogs.filters.event'),
      options: AUDIT_LOG_COMMON_EVENTS.map((event) => ({
        label: this.i18n.instant(`auditLogs.events.${event}`),
        value: event,
      })),
    },
    {
      // The value sent is the fully-qualified class name the filter compares
      // against; the label is the short kind. See `morph-actor`.
      key: 'causerType',
      label: this.i18n.instant('auditLogs.filters.causer'),
      options: MORPH_ACTOR_KINDS.map((kind) => ({
        label: this.i18n.instant(`auditLogs.actors.${kind}`),
        value: MORPH_ACTOR_CLASSES[kind],
      })),
    },
    {
      // `whereBetween('created_at', $dates)`. The URL carries the pair as one
      // `from,to` scalar and the API service splits it into the
      // `dateRange[0]`/`dateRange[1]` array Laravel requires.
      kind: 'date-range',
      key: 'dateRange',
      label: this.i18n.instant('auditLogs.filters.dateRange'),
    },
    // `subjectType` is deliberately **not** offered as a control. The filter is
    // an exact match on the stored fully-qualified class name, and nothing on
    // this guard enumerates the audited models — so a text box would ask the
    // operator to type a PHP namespace and silently return nothing when they
    // got it wrong. It stays in the filter spec because a deep link from a
    // record's own page can still carry it.
  ]);

  ngOnInit(): void {
    this.list = new ListPageController<AuditLog, AuditLogFilters>(
      {
        filters: AUDIT_LOG_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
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

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  detailLink(row: AuditLog): (string | number)[] {
    return ['/audit-logs', row.id];
  }

  /**
   * Fetches the filtered rows and saves them as CSV.
   *
   * The API returns JSON, so the conversion happens here. The columns mirror
   * the table plus the raw `properties`, which is the reason an audit row is
   * worth exporting at all.
   */
  exportCsv(): void {
    if (this.exporting()) {
      return;
    }

    this.exporting.set(true);
    this.api
      .exportRows(this.list.query())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.exporting.set(false);

          if (rows.length === 0) {
            this.toast.error('auditLogs.export.empty');
            return;
          }

          downloadBlob(
            toCsvBlob(rows, [
              {
                header: this.i18n.instant('auditLogs.columns.when'),
                value: (row) => row.created_at,
              },
              {
                header: this.i18n.instant('auditLogs.columns.description'),
                value: (row) => row.description,
              },
              { header: this.i18n.instant('auditLogs.columns.event'), value: (row) => row.event },
              {
                header: this.i18n.instant('auditLogs.columns.subject'),
                value: (row) => joinType(classBasename(row.subject_type), row.subject_id),
              },
              {
                header: this.i18n.instant('auditLogs.columns.causer'),
                value: (row) => joinType(classBasename(row.causer_type), row.causer_id),
              },
              {
                header: this.i18n.instant('auditLogs.fields.properties'),
                value: (row) => row.properties,
              },
            ]),
            `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
            this.document,
          );

          this.toast.success('auditLogs.export.success');
        },
        error: (error: ApiError) => {
          this.exporting.set(false);
          this.toast.error(error.message);
        },
      });
  }
}

/** `Order #12`, or just the type when the id is missing. */
function joinType(type: string | null, id: number | string | null): string | null {
  if (!type) {
    return null;
  }
  return id === null || id === undefined ? type : `${type} #${id}`;
}
