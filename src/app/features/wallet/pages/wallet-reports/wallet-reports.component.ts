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
import { PageStatus } from '@shared/utils/page-status';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import { exportStatusLabels, exportStatusVariant } from '../wallet-views';

/** How often the export status is re-read while the job is still running. */
const EXPORT_POLL_INTERVAL_MS = 3000;

/**
 * The liability report, and the wallet's async export.
 *
 * **Liability is one row per currency the store actually holds balances in** —
 * the query derives the currency list from the accounts themselves, so a store
 * with no wallets sees no rows rather than a row of zeroes.
 *
 * ⚠️ **The export cannot be downloaded from here.** `POST /wallet/exports`
 * queues a real job and `GET /wallet/exports/{uuid}` reports its progress, but
 * the `download` route answers the same JSON row — `storage_disk`, `file_path`
 * and `checksum` are server-side storage details, and there is no stream and no
 * signed URL anywhere on this guard. The page therefore polls to completion and
 * reports the row count and checksum instead of offering a button it cannot
 * honour. Recorded in `tenant-dashboard-frontend-documentation/backend-patches/`.
 */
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
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly exportStatusLabelMap = translatedComputed(() => exportStatusLabels(this.i18n));
  readonly exportVariant = exportStatusVariant;

  readonly liabilityColumns = translatedComputed(() => [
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
      header: this.i18n.instant('wallet.reports.liability.accounts'),
      align: 'end' as const,
    },
    {
      key: 'open_cases',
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

  startExport(): void {
    if (this.exportBusy()) {
      return;
    }

    this.stopPolling();
    this.exportError.set(null);
    this.exportState.set(null);
    this.exportBusy.set(true);

    this.api
      .startExport({ export_type: this.exportForm.getRawValue().export_type })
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
    this.api
      .showExport(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => {
          if (!state) {
            this.stopPolling();
            return;
          }

          this.exportState.set(state);
          if (isTerminalExportStatus(enumValue(state.status))) {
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
