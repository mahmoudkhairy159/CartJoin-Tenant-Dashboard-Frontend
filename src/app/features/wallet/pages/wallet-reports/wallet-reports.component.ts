import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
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
  WALLET_EXPORT_TYPES,
  WalletExport,
  WalletExportType,
  WalletLiability,
  WalletLiabilityRow,
  enumValue,
  exportStatusFromName,
  isTerminalExportStatus,
} from '@domain/models/wallet.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { formatMoney } from '@shared/pipes/money.pipe';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { WalletExportStatus } from '@domain/enums/wallet-export-status';
import { PageStatus } from '@shared/utils/page-status';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import { exportStatusLabels, exportStatusVariant } from '../wallet-views';

/** How often the export status is re-read while the job is still running. */
const EXPORT_POLL_INTERVAL_MS = 3000;

/** Period liability and authenticated downloads for queued CSV exports. */
@Component({
  selector: 'app-wallet-reports',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    LocalDateTimePipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-reports.component.html',
  styleUrl: './wallet-reports.component.scss',
})
export class WalletReportsComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WalletApiService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissions = WALLET_PERMISSIONS;
  readonly exportTypes = WALLET_EXPORT_TYPES;

  readonly liabilityStatus = signal<PageStatus>('loading');
  readonly liabilityError = signal('errors.generic');
  readonly liability = signal<WalletLiability | null>(null);

  readonly exportState = signal<WalletExport | null>(null);
  readonly exportBusy = signal(false);
  readonly exportError = signal<string | null>(null);
  /** Set from the 202 before the first poll answers, so the chip is never blank. */
  readonly queuedStatus = signal<number | null>(null);
  readonly completed = WalletExportStatus.COMPLETED;
  readonly period = this.fb.group({ date_from: '', date_to: '', currency_id: this.fb.control<number | null>(null) });
  private exportGeneration = 0;
  private reportRequest = 0;
  private pollFailures = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly exportStatusLabelMap = translatedComputed(() => exportStatusLabels(this.i18n));
  readonly exportVariant = exportStatusVariant;

  readonly liabilityColumns = translatedComputed(() => [
    ...(['opening_balance', 'credits', 'debits', 'closing_balance'] as const).map(key => ({
      key, header: this.i18n.instant('walletOps.' + key), cell: (row: WalletLiabilityRow) => row[key] ?? '—',
    })),
    { key: 'currency_code', header: this.i18n.instant('wallet.accounts.columns.currency') },
    {
      key: 'posted_liability',
      header: this.i18n.instant('wallet.reports.liability.posted'),
      align: 'end' as const,
      cell: (row: WalletLiabilityRow) =>
        formatMoney(row.posted_liability, this.locale, row.currency_code),
    },
    {
      key: 'held_amount',
      header: this.i18n.instant('wallet.reports.liability.held'),
      align: 'end' as const,
      cell: (row: WalletLiabilityRow) =>
        formatMoney(row.held_amount, this.locale, row.currency_code),
    },
    {
      key: 'available_liability',
      header: this.i18n.instant('wallet.reports.liability.available'),
      align: 'end' as const,
      cell: (row: WalletLiabilityRow) =>
        formatMoney(row.available_liability, this.locale, row.currency_code),
    },
    {
      key: 'active_accounts',
      cell: (row: WalletLiabilityRow) => row.active_accounts == null ? '—' : String(row.active_accounts),
      header: this.i18n.instant('wallet.reports.liability.accounts'),
      align: 'end' as const,
    },
    {
      key: 'open_cases',
      cell: (row: WalletLiabilityRow) => row.open_cases == null ? '—' : String(row.open_cases),
      header: this.i18n.instant('wallet.reports.liability.openCases'),
      align: 'end' as const,
    },
  ]);

  readonly liabilityRows = computed(() => this.liability()?.rows ?? []);

  /** The current export status, from the poll if it has answered, else the 202. */
  readonly exportStatusValue = computed(
    () => enumValue(this.exportState()?.status) ?? this.queuedStatus(),
  );

  readonly exportForm = this.fb.group({
    export_type: this.fb.control<WalletExportType>('ledger', Validators.required),
  });

  constructor() {
    this.loadLiability();
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  loadLiability(): void {
    const current = ++this.reportRequest;
    this.liabilityStatus.set('loading');
    this.api
      .liability(this.filterValues())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          if (current !== this.reportRequest) return;
          this.liability.set(report ?? null);
          this.liabilityStatus.set('ready');
        },
        error: (error: ApiError) => {
          if (current !== this.reportRequest) return;
          this.liabilityError.set(error.message || 'errors.generic');
          this.liabilityStatus.set('error');
        },
      });
  }

  startExport(): void {
    if (this.exportBusy()) {
      return;
    }

    this.exportGeneration++;
    this.stopPolling();
    this.exportError.set(null);
    this.exportState.set(null);
    this.exportBusy.set(true);
    this.pollFailures = 0;
    this.queuedStatus.set(null);

    this.api
      .startExport({ export_type: this.exportForm.getRawValue().export_type, filters: this.filterValues() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          this.exportBusy.set(false);
          if (!dispatch?.public_id) {
            this.exportError.set('errors.generic');
            return;
          }
          // The 202 reports the status as the enum case **name**; every later
          // read reports it as an integer.
          this.queuedStatus.set(exportStatusFromName(dispatch.status));
          this.exportState.set({ public_id: dispatch.public_id } as WalletExport);
          this.toast.success('wallet.reports.export.queued');
          this.schedulePoll(dispatch.public_id);
        },
        error: (error: ApiError) => {
          this.exportBusy.set(false);
          this.exportError.set(error.message || 'errors.generic');
        },
      });
  }

  private schedulePoll(publicId: string): void {
    this.pollTimer = setTimeout(() => this.pollExport(publicId), EXPORT_POLL_INTERVAL_MS);
  }

  private pollExport(publicId: string): void {
    const generation = this.exportGeneration;
    this.api
      .showExport(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          if (generation !== this.exportGeneration) return;
          if (!state) {
            this.stopPolling();
            return;
          }

          this.pollFailures = 0;
          this.exportError.set(null);
          this.exportState.set(state);
          if (isTerminalExportStatus(enumValue(state.status))) {
            this.stopPolling();
            return;
          }
          this.schedulePoll(publicId);
        },
        error: (error: ApiError) => {
          if (generation !== this.exportGeneration) return;
          if (++this.pollFailures < 4 && (!error.statusCode || error.statusCode >= 500)) {
            this.schedulePoll(publicId);
            return;
          }
          this.exportError.set(error.message || 'errors.generic');
          this.stopPolling();
        },
      });
  }

  retryExport(publicId: string): void {
    this.pollFailures = 0;
    this.exportError.set(null);
    this.stopPolling();
    this.pollExport(publicId);
  }

  download(publicId: string): void {
    this.api.downloadExport(publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, `wallet-${publicId}.csv`),
      error: (error: ApiError) => this.exportError.set(error.message || 'errors.generic'),
    });
  }

  private filterValues(): Record<string, string | number> {
    const result: Record<string, string | number> = {};
    const {date_from, date_to, currency_id} = this.period.getRawValue();
    if (date_from) result['date_from'] = date_from;
    if (date_to) result['date_to'] = date_to;
    if (currency_id) result['currency_id'] = currency_id;
    return result;
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
