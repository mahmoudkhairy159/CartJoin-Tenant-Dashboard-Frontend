import { RouterLink } from '@angular/router';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, TimeoutError, exhaustMap, map, merge, timeout, timer } from 'rxjs';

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
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatCardComponent, StatCardTone } from '@shared/components/stat-card/stat-card.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { PageStatus } from '@shared/utils/page-status';
import { revenueSnapshot } from '../../revenue-snapshot';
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
  'manual_vendor_adjustments',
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
    RouterLink,
    DateRangeComponent,
    FormsModule,
    TranslatePipe,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DataTableCellDirective,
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
  readonly signedRevenue = ['net_revenue', 'net_external'] as const;
  readonly revenueDetails = ['gross_by_provider', 'refunded_by_rail'] as const;

  private readonly api = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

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
  readonly downloading = signal(false);
  /** The queued job's id — the artifact is addressed by it, never by a URL. */
  readonly exportJobId = signal<string | null>(null);
  private snapshotRequest: Subscription | null = null;
  private poll: Subscription | null = null;
  private enqueueRequest: Subscription | null = null;
  private downloadRequest: Subscription | null = null;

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

  private readonly split = computed(() => {
    const data = this.record()?.data;
    return splitReportData(this.type() === 'revenue' && data ? revenueSnapshot(data) : data);
  });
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
  readonly tables = translatedComputed<readonly ReportTableView[]>(() =>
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

  /** Ready only once the job says so; the artifact is fetched by job id then. */
  readonly exportReady = computed(() => {
    const status = this.exportStatus();
    return status?.status === 'ready' && this.exportJobId() !== null;
  });

  /** A failed job's server reason, mapped to copy when we have it. */
  readonly failureMessage = computed(() => {
    const status = this.exportStatus();
    if (status?.status !== 'failed') {
      return null;
    }
    const reason = status.reason;
    return reason ? `reports.export.reason.${reason}` : 'reports.export.failed';
  });

  constructor() {
    let routeType: string | null = null;
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('type');
      routeType = requested;
      this.applyQueryParams(this.route.snapshot.queryParamMap);
      this.resetExport();

      // An unknown type is not an error server-side — it answers
      // `available: false`, indistinguishable from an ungenerated report — so
      // it is named here rather than silently rewritten to `revenue`.
      if (requested && !isReportType(requested)) {
        this.cancelSnapshotRead();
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

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      // On a type change the path subscription reads the new query parameters.
      if (this.route.snapshot.paramMap.get('type') === routeType && this.applyQueryParams(params)) {
        this.resetExport();
        this.reload();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cancelSnapshotRead();
      this.poll?.unsubscribe();
      this.enqueueRequest?.unsubscribe();
      this.downloadRequest?.unsubscribe();
    });
  }

  selectType(type: ReportType): void {
    // The type lives in the URL so a report is shareable.
    void this.router.navigate(['/reports', type], { queryParamsHandling: 'preserve' });
  }

  setPeriod(period: ReportGranularity): void {
    this.period.set(period);
    // The queued export froze the previous period at enqueue; keeping its
    // ready state on screen would offer one period's file under another's
    // controls. Reset instead of presenting a stale artifact.
    this.updateFilters();
  }

  setFrom(value: string): void {
    this.from.set(value);
    // The server defaults `to` to `from`; keeping them in step avoids an
    // accidental backwards range, which is a 422.
    if (this.to() < value) {
      this.to.set(value);
    }
    this.updateFilters();
  }

  setTo(value: string): void {
    this.to.set(value);
    this.updateFilters();
  }

  private applyQueryParams(params: ParamMap): boolean {
    const requestedPeriod = params.get('period');
    const period = REPORT_GRANULARITIES.find((value) => value === requestedPeriod) ?? 'daily';
    const from = params.get('from') ?? today();
    const to = params.get('to') ?? from;
    if (this.period() === period && this.from() === from && this.to() === to) {
      return false;
    }

    this.period.set(period);
    this.from.set(from);
    this.to.set(to);
    return true;
  }

  private updateFilters(): void {
    this.resetExport();
    this.reload();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { period: this.period(), from: this.from(), to: this.to() },
      queryParamsHandling: 'merge',
    });
  }

  reload(): void {
    this.cancelSnapshotRead();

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

    this.errorMessage.set('errors.generic');
    this.snapshotRequest = this.api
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

  private cancelSnapshotRead(): void {
    this.snapshotRequest?.unsubscribe();
    this.snapshotRequest = null;
  }

  metricLabel(key: string): string {
    const label = `reports.metrics.${key}`;
    const translated = this.i18n.instant(label);
    return translated === label ? key.replace(/_/g, ' ') : translated;
  }

  /**
   * A money figure is toned as positive and carries the currency icon; every
   * other scalar is a neutral count. Purely presentational — an unlisted key
   * simply renders neutral, and nothing here parses the value.
   */
  readonly isMoneyMetric = (key: string): boolean => MONEY_METRIC_KEYS.has(key);

  metricTone(key: string): StatCardTone {
    return MONEY_METRIC_KEYS.has(key) && key !== 'manual_vendor_adjustments'
      ? 'success'
      : 'neutral';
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

    this.resetExport();
    this.exporting.set(true);
    this.exportStatus.set(null);
    this.exportJobId.set(null);

    this.enqueueRequest = this.api
      .startExport(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(timeout(15_000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          if (!dispatch?.job_id) {
            this.exporting.set(false);
            this.toast.error('errors.generic');
            return;
          }
          this.exportJobId.set(dispatch.job_id);
          this.watch(dispatch.job_id);
        },
        error: (error: ApiError | TimeoutError) => {
          this.exporting.set(false);
          this.toast.error(
            error instanceof TimeoutError ? 'reports.export.timeout' : error.message,
          );
        },
      });
  }

  /**
   * Fetches the finished artifact by job id on the fixed authenticated path —
   * the status payload never names a URL and none is ever rendered as an
   * anchor. A 404 (expired, or another actor's job) offers re-run, not a retry.
   */
  downloadExport(): void {
    const jobId = this.exportJobId();
    if (!jobId || !this.exportReady() || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.downloadRequest = this.api
      .download(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          downloadBlob(blob, `${this.type()}_${jobId}.json`, this.document);
        },
        error: (error: ApiError) => {
          this.downloading.set(false);
          // A dead artifact is the same story as a dead job: re-run, never
          // retry the link.
          this.exportStatus.set(null);
          this.exportJobId.set(null);
          this.toast.error(error.statusCode === 404 ? 'reports.export.expired' : error.message);
        },
      });
  }

  /** Cancels any poll/download and clears the artifact from the screen. */
  private resetExport(): void {
    this.enqueueRequest?.unsubscribe();
    this.enqueueRequest = null;
    this.poll?.unsubscribe();
    this.poll = null;
    this.downloadRequest?.unsubscribe();
    this.downloadRequest = null;
    this.exporting.set(false);
    this.downloading.set(false);
    this.exportStatus.set(null);
    this.exportJobId.set(null);
  }

  /**
   * Polls until the job reports a terminal status, or until the timeout.
   *
   * The job is matched to the calling actor server-side, so a 404 here means
   * the job is gone (the cache entry lives a day) rather than forbidden.
   */
  private watch(jobId: string): void {
    this.poll?.unsubscribe();
    const requests = timer(0, POLL_INTERVAL_MS).pipe(
      exhaustMap(() => this.api.exportStatus(jobId).pipe(timeout(15_000))),
    );
    const deadline = timer(POLL_TIMEOUT_MS).pipe(map(() => null));
    // The outer subscription owns the active request, so a reset aborts it
    // along with the timer. A separate deadline also bounds slow responses.
    this.poll = merge(requests, deadline)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          if (!status) {
            this.stopPolling();
            this.toast.error(status === null ? 'reports.export.timeout' : 'errors.generic');
            return;
          }
          this.exportStatus.set(status);
          if (!isTerminalReportExportStatus(status.status)) {
            return;
          }
          this.stopPolling();
          if (status.status === 'ready') {
            this.toast.success('reports.export.ready');
            if (this.type() === 'coupons' || this.type() === 'profit') {
              this.reload();
            }
          } else {
            this.toast.error(
              status.reason ? `reports.export.reason.${status.reason}` : 'reports.export.failed',
            );
          }
        },
        error: (error: ApiError | TimeoutError) => {
          this.stopPolling();
          this.toast.error(
            error instanceof TimeoutError
              ? 'reports.export.timeout'
              : error.statusCode === 404
                ? 'reports.export.expired'
                : error.message,
          );
        },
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
