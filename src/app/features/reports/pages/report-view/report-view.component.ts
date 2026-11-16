import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, timer } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  REPORT_GRANULARITIES,
  REPORT_TYPES,
  ReportExportStatus,
  ReportGranularity,
  ReportPayload,
  ReportType,
  isReportType,
  isTerminalReportExportStatus,
  isValidReportRange,
  splitReportData,
} from '@domain/models/report.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatCardComponent, StatCardTone } from '@shared/components/stat-card/stat-card.component';
import { PageStatus } from '@shared/utils/page-status';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportsApiService } from '../../services/reports-api.service';

/** One record list from the payload, ready for `app-data-table`. */
interface ReportTableView {
  readonly key: string;
  readonly label: string;
  readonly rows: readonly Record<string, unknown>[];
  readonly columns: readonly DataTableColumn<Record<string, unknown>>[];
}

/**
 * Metric keys whose value is a money string, for tone and icon only.
 *
 * The payload is per-type and undocumented, so this is a display hint, never a
 * contract: an unlisted key renders as a neutral count, and the value itself is
 * printed exactly as it arrived either way (surface rule 5).
 */
const MONEY_METRIC_KEYS: ReadonlySet<string> = new Set([
  'paid_total',
  'refunded_total',
  'net_revenue',
  'gross_sales',
  'net_sales',
  'discount_total',
  'discounts',
  'refunds',
  'tax_collected',
  'shipping_collected',
  'revenue',
  'profit',
  'cost_total',
  'pending_total',
  'average_order_value',
]);

/** How often the export job is polled, and how long before giving up. */
const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120000;

/**
 * One report at a time: pick the type and the period, read the snapshot.
 *
 * ⚠️ **Reports are precomputed.** The backend looks for an **exact**
 * `(granularity, from, to)` snapshot written by the nightly job; anything else
 * answers `available: false` with HTTP 200. So the unavailable state is a
 * first-class outcome here, not an error — and the copy says the period has
 * not been generated rather than "no data", because the two are
 * indistinguishable in the response.
 *
 * ⚠️ **The payload's shape is per-type and undocumented.** Rather than declare
 * ten shapes it cannot verify, this screen renders what it is given: scalars as
 * metric cards, arrays of records as tables, and anything else through the JSON
 * viewer. A generator that grows a field shows it without a frontend change.
 *
 * The period rules are enforced client-side because the backend's `abort_unless`
 * answers a **bare 422 with no validation body** — there would be nothing to
 * map onto a field.
 *
 * The export is an async job with this module's own vocabulary (`ready`, not
 * `COMPLETED`), so it is polled here rather than through the shared
 * export-button.
 */
@Component({
  selector: 'app-report-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateRangeComponent,
    FormsModule,
    TranslatePipe,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DateFieldComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    JsonViewerComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatCardComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  private readonly api = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissions = REPORT_PERMISSIONS;
  readonly types = REPORT_TYPES;
  readonly granularities = REPORT_GRANULARITIES;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rangeError = signal<string | null>(null);
  readonly record = signal<ReportPayload | null>(null);

  /**
   * A `:type` outside the ten-key union.
   *
   * The backend would answer 200 `available: false` — the same response a real
   * report with no snapshot gives — so this state exists only because the union
   * is checked first. Coercing the segment to `revenue` instead made the
   * address bar disagree with the screen.
   */
  readonly unknownType = signal(false);

  readonly type = signal<ReportType>('revenue');
  readonly period = signal<ReportGranularity>('daily');
  readonly from = signal(today());
  readonly to = signal(today());

  readonly exportStatus = signal<ReportExportStatus | null>(null);
  readonly exporting = signal(false);
  private poll: Subscription | null = null;

  readonly typeLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(REPORT_TYPES.map((key) => [key, this.i18n.instant(`reports.types.${key}`)])),
  );
  readonly granularityLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      REPORT_GRANULARITIES.map((key) => [key, this.i18n.instant(`reports.periods.${key}`)]),
    ),
  );
  readonly dash = translatedComputed(() => this.i18n.instant('reports.emptyValue'));

  readonly available = computed(() => this.record()?.available === true);
  readonly unavailableReason = computed(() => this.record()?.reason ?? null);

  private readonly split = computed(() => splitReportData(this.record()?.data));
  readonly metrics = computed(() => this.split().metrics);
  readonly rest = computed(() => this.split().rest);

  /**
   * Each record list as a shared-table definition.
   *
   * The columns are the generator's own keys, unioned across rows, so they are
   * built here rather than declared: nothing about a report payload is known
   * ahead of time. The value formatting stays in `cellValue`, which the column's
   * `cell` closure calls — so the em-dash placeholder and the verbatim money
   * string survive the move off the hand-written table.
   */
  readonly tables = computed<readonly ReportTableView[]>(() =>
    this.split().tables.map((table) => ({
      key: table.key,
      label: this.metricLabel(table.key),
      rows: table.rows,
      columns: table.columns.map((column) => ({
        key: column,
        header: this.metricLabel(column),
        cell: (row: Record<string, unknown>) => this.cellValue(row, column),
      })),
    })),
  );

  /** Ready only once the job says so; the URL is absent until then. */
  readonly downloadUrl = computed(() => {
    const status = this.exportStatus();
    return status?.status === 'ready' ? (status.download_url ?? null) : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('type');

      // An unknown type is not an error server-side — it answers
      // `available: false`, indistinguishable from an ungenerated report — so
      // it is named here rather than silently rewritten to `revenue`.
      if (requested && !isReportType(requested)) {
        this.unknownType.set(true);
        this.record.set(null);
        this.rangeError.set(null);
        this.status.set('ready');
        return;
      }

      this.unknownType.set(false);
      this.type.set(requested && isReportType(requested) ? requested : 'revenue');
      this.reload();
    });

    this.destroyRef.onDestroy(() => this.poll?.unsubscribe());
  }

  selectType(type: ReportType): void {
    // The type lives in the URL so a report is shareable.
    void this.router.navigate(['/reports', type]);
  }

  setPeriod(period: ReportGranularity): void {
    this.period.set(period);
    this.reload();
  }

  setFrom(value: string): void {
    this.from.set(value);
    // The server defaults `to` to `from`; keeping them in step avoids an
    // accidental backwards range, which is a 422.
    if (this.to() < value) {
      this.to.set(value);
    }
    this.reload();
  }

  setTo(value: string): void {
    this.to.set(value);
    this.reload();
  }

  reload(): void {
    // Nothing to ask for: the type is not one the generators answer to.
    if (this.unknownType()) {
      return;
    }

    // `abort_unless` answers a bare 422 with no body, so the rules are checked
    // here to produce a message worth reading.
    if (!isValidReportRange(this.from(), this.to())) {
      this.rangeError.set('reports.errors.range');
      this.status.set('ready');
      this.record.set(null);
      return;
    }

    this.rangeError.set(null);
    this.status.set('loading');

    this.api
      .read(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payload) => {
          this.record.set(payload ?? null);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  metricLabel(key: string): string {
    // The keys are the generator's own (`paid_total`, `payment_count`), and
    // there are too many across ten types to translate one by one — so they
    // are humanised rather than left as identifiers or faked as translations.
    return key.replace(/_/g, ' ');
  }

  /**
   * A money figure is toned as positive and carries the currency icon; every
   * other scalar is a neutral count. Purely presentational — an unlisted key
   * simply renders neutral, and nothing here parses the value.
   */
  readonly isMoneyMetric = (key: string): boolean => MONEY_METRIC_KEYS.has(key);

  metricTone(key: string): StatCardTone {
    return MONEY_METRIC_KEYS.has(key) ? 'success' : 'neutral';
  }

  metricIcon(key: string): string {
    return MONEY_METRIC_KEYS.has(key) ? 'ri-money-dollar-circle-line' : 'ri-bar-chart-2-line';
  }

  formatValue(value: string | number | boolean | null): string {
    if (value === null || value === '') {
      return this.dash();
    }
    if (typeof value === 'boolean') {
      return this.i18n.instant(value ? 'status.active' : 'status.inactive');
    }
    // Money arrives as a decimal string and is shown verbatim: parsing it to a
    // number would lose precision (surface rule 5).
    return String(value);
  }

  cellValue(row: Record<string, unknown>, column: string): string {
    const value = row[column];
    if (value === null || value === undefined || value === '') {
      return this.dash();
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  /** Queues an export of exactly what is on screen, then polls for it. */
  startExport(): void {
    if (this.exporting() || !isValidReportRange(this.from(), this.to())) {
      return;
    }

    this.exporting.set(true);
    this.exportStatus.set(null);

    this.api
      .startExport(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          if (!dispatch?.job_id) {
            this.exporting.set(false);
            this.toast.error('errors.generic');
            return;
          }
          this.watch(dispatch.job_id);
        },
        error: (error: ApiError) => {
          this.exporting.set(false);
          this.toast.error(error.message);
        },
      });
  }

  /**
   * Polls until the job reports a terminal status, or until the timeout.
   *
   * The job is matched to the calling actor server-side, so a 404 here means
   * the job is gone (the cache entry lives a day) rather than forbidden.
   */
  private watch(jobId: string): void {
    this.poll?.unsubscribe();
    const startedAt = Date.now();

    this.poll = timer(0, POLL_INTERVAL_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
          this.stopPolling();
          this.toast.error('reports.export.timeout');
          return;
        }

        this.api
          .exportStatus(jobId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (status) => {
              this.exportStatus.set(status ?? null);

              if (!isTerminalReportExportStatus(status?.status)) {
                return;
              }

              this.stopPolling();
              if (status?.status === 'ready') {
                this.toast.success('reports.export.ready');
              } else {
                this.toast.error('reports.export.failed');
              }
            },
            error: (error: ApiError) => {
              this.stopPolling();
              this.toast.error(error.statusCode === 404 ? 'reports.export.expired' : error.message);
            },
          });
      });
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
    this.exporting.set(false);
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}
