import { OrderRewardWorkComponent } from '../order-reward-work/order-reward-work.component';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  LOYALTY_EXPORT_REPORT_TYPES,
  LOYALTY_EXPORT_REPORT_TYPE_VALUES,
  LoyaltyAging,
  LoyaltyEngagement,
  LoyaltyExportReportType,
  LoyaltyExportStatusResponse,
  LoyaltyLiability,
  exportStatusValue,
  isTerminalExportStatus,
} from '@domain/models/loyalty.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { PageStatus } from '@shared/utils/page-status';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { exportStatusLabels, exportStatusVariant, exportTypeLabels } from '../loyalty-views';

/** How often the export status is re-read while the job is still running. */
const EXPORT_POLL_INTERVAL_MS = 3000;

/**
 * The four loyalty reports, reconciliation, and the module's export.
 *
 * **Three separate grants, three separate panels.** Liability and aging share
 * `liability.view`, engagement is `reports.view`, and reconciliation is
 * `reconcile` — so a role that may read the money view need not be able to run
 * reconciliation. Each panel loads only when its own permission allows it.
 *
 * ⚠️ **Reconciliation is a `GET` that writes.** It walks every account,
 * records a mismatch row per drift and resolves risk alerts that no longer
 * drift, so it is never run on page load — only from an explicit, confirmed
 * button.
 *
 * **The export is polled here rather than by the shared export button.** The
 * shared component's contract needs `job_id`, `estimated_count`,
 * `requested_at` and `completed_at`; this module returns `public_id`,
 * `status`, `download_available`, `row_count` and `expires_at`. Adapting would
 * mean inventing fields, so this page drives the poll itself and stops as soon
 * as the status can no longer change.
 */
@Component({
  selector: 'app-loyalty-reports',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    OrderRewardWorkComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-reports.component.html',
  styleUrl: './loyalty-reports.component.scss',
})
export class LoyaltyReportsComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(LoyaltyApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = LOYALTY_PERMISSIONS;
  readonly reportTypes = LOYALTY_EXPORT_REPORT_TYPE_VALUES;

  readonly liabilityStatus = signal<PageStatus>('loading');
  readonly liabilityError = signal('errors.generic');
  readonly liability = signal<LoyaltyLiability | null>(null);

  readonly agingStatus = signal<PageStatus>('loading');
  readonly aging = signal<LoyaltyAging | null>(null);

  readonly engagementStatus = signal<PageStatus>('loading');
  readonly engagementError = signal('errors.generic');
  readonly engagement = signal<LoyaltyEngagement | null>(null);

  readonly reconciliation = signal<number | null>(null);
  readonly reconciliationStatus = signal<number | null>(null);
  readonly exportState = signal<LoyaltyExportStatusResponse | null>(null);
  readonly exportBusy = signal(false);
  readonly exportError = signal<string | null>(null);
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly exportTypeLabelMap = translatedComputed(() => exportTypeLabels(this.i18n));
  readonly exportStatusLabelMap = translatedComputed(() => exportStatusLabels(this.i18n));
  readonly exportVariant = exportStatusVariant;

  readonly liabilityRows = computed(() => {
    const report = this.liability();
    if (!report) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('loyalty.reports.liability.outstanding'),
        value: report.outstanding_points,
      },
      {
        label: this.i18n.instant('loyalty.reports.liability.reserved'),
        value: report.reserved_points,
      },
      {
        label: this.i18n.instant('loyalty.reports.liability.available'),
        value: report.available_points,
      },
      {
        // Already negative on the wire; printed as it arrived.
        label: this.i18n.instant('loyalty.reports.liability.negative'),
        value: report.negative_points,
      },
    ];
  });

  readonly engagementRows = computed(() => {
    const report = this.engagement();
    if (!report) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('loyalty.reports.engagement.activeAccounts'),
        value: report.active_accounts,
      },
      {
        label: this.i18n.instant('loyalty.reports.engagement.lifetimeEarned'),
        value: report.lifetime_earned,
      },
      {
        label: this.i18n.instant('loyalty.reports.engagement.lifetimeRedeemed'),
        value: report.lifetime_redeemed,
      },
    ];
  });

  readonly exportForm = this.fb.group({
    report_type: this.fb.control<LoyaltyExportReportType>(
      LOYALTY_EXPORT_REPORT_TYPES.ACCOUNTS,
      Validators.required,
    ),
  });

  readonly exportStatusChipValue = computed(() => exportStatusValue(this.exportState()?.status));

  constructor() {
    this.loadLiability();
    this.loadAging();
    this.loadEngagement();

    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  // ------------------------------------------------------------------
  // Reports
  // ------------------------------------------------------------------

  loadLiability(): void {
    this.liabilityStatus.set('loading');
    this.api
      .liability()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.liability.set(report ?? null);
          this.liabilityStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.liabilityError.set(error.message || 'errors.generic');
          this.liabilityStatus.set('error');
        },
      });
  }

  loadAging(): void {
    this.agingStatus.set('loading');
    this.api
      .aging()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.aging.set(report ?? null);
          this.agingStatus.set('ready');
        },
        // Aging shares liability's permission and its panel's error state, so
        // it does not carry a second message of its own.
        error: () => this.agingStatus.set('error'),
      });
  }

  loadEngagement(): void {
    this.engagementStatus.set('loading');
    this.api
      .engagement()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.engagement.set(report ?? null);
          this.engagementStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.engagementError.set(error.message || 'errors.generic');
          this.engagementStatus.set('error');
        },
      });
  }

  /** Explicit and confirmed, because this read writes. */
  confirmReconciliation(): void {
    this.confirm.run(
      {
        title: 'loyalty.reports.reconciliation.title',
        body: 'loyalty.reports.reconciliation.prompt',
        confirmLabel: 'loyalty.reports.reconciliation.confirm',
        destructive: false,
      },
      () => this.api.runReconciliation(),
      {
        success: 'loyalty.reports.reconciliation.success',
        onSuccess: (result) => {
          this.reconciliation.set(result?.mismatches ?? null);
          this.reconciliationStatus.set(result?.status ?? null);
        },
      },
    );
  }

  // ------------------------------------------------------------------
  // Export
  // ------------------------------------------------------------------

  refreshReconciliation(): void {
    this.api.latestReconciliation().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (run) => {
        this.reconciliation.set(run?.mismatches ?? null);
        this.reconciliationStatus.set(run?.status ?? null);
      },
      error: (error: ApiError) => this.toast.error(error.message || 'errors.generic'),
    });
  }

  startExport(): void {
    if (this.exportBusy()) {
      return;
    }

    this.stopPolling();
    this.exportError.set(null);
    this.exportBusy.set(true);

    this.api
      .startExport({ report_type: this.exportForm.getRawValue().report_type })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          this.exportBusy.set(false);
          if (!dispatch?.public_id) {
            this.exportError.set('errors.generic');
            return;
          }
          this.exportState.set({ public_id: dispatch.public_id, status: dispatch.status });
          this.toast.success('loyalty.reports.export.queued');
          this.schedulePoll(dispatch.public_id);
        },
        error: (error: ApiError) => {
          this.exportBusy.set(false);
          this.exportError.set(error.message || 'errors.generic');
        },
      });
  }

  /** `download_available` already folds in "completed and not expired". */
  download(): void {
    const publicId = this.exportState()?.public_id;
    if (!publicId) {
      return;
    }

    this.api
      .downloadExport(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `loyalty-export-${publicId}.csv`),
        error: (error: ApiError) => this.exportError.set(error.message || 'errors.generic'),
      });
  }

  private schedulePoll(publicId: string): void {
    this.pollTimer = setTimeout(() => this.pollExport(publicId), EXPORT_POLL_INTERVAL_MS);
  }

  private pollExport(publicId: string): void {
    this.api
      .showExport(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          // `{}` with a 200 means the export is not readable; there is nothing
          // further to poll for, so the last known state stands.
          if (!state?.public_id) {
            this.stopPolling();
            return;
          }

          this.exportState.set(state);
          if (isTerminalExportStatus(state.status)) {
            this.stopPolling();
            return;
          }
          this.schedulePoll(publicId);
        },
        // A transient failure ends the poll rather than retrying forever; the
        // operator can queue the export again.
        error: (error: ApiError) => {
          this.exportError.set(error.message || 'errors.generic');
          this.stopPolling();
        },
      });
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
