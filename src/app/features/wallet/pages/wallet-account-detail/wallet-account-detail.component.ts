import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  WalletAdjustmentDirection,
  WalletAdjustmentDirectionValues,
} from '@domain/enums/wallet-adjustment-direction';
import {
  WALLET_AMOUNT_PATTERN,
  WALLET_NOTE_MAX_LENGTH,
  WALLET_REASON_CODE_MAX_LENGTH,
  WalletAccount,
  WalletLedgerEntry,
  canBeginClosingAccount,
  canCloseAccount,
  canFreezeAccount,
  canUnfreezeAccount,
  enumValue,
} from '@domain/models/wallet.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { PageStatus } from '@shared/utils/page-status';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import {
  accountStatusLabels,
  accountStatusVariant,
  chipValue,
  directionLabels,
  entryTypeLabels,
  entryTypeVariant,
  ledgerColumns,
} from '../wallet-views';

/** Which lifecycle move the reason form is currently collecting a code for. */
type LifecycleAction = 'freeze' | 'unfreeze' | 'begin-closing' | 'abort-closing' | 'close';

/**
 * One customer's wallet: its balances, its lifecycle, and its ledger.
 *
 * **The ledger has its own permission.** `accounts.show` opens this page;
 * reading the entries needs `ledger.show` too, so the second tab is absent for
 * a role that holds only the first — and its absence is not an error.
 *
 * **Every lifecycle move needs a reason code**, a free `string|max:64` with no
 * catalogue anywhere on this guard, so the operator types it. Only the legal
 * move out of the current status is offered: a refused transition is a **409**,
 * and the state machine is mirrored in `wallet.model.ts`.
 *
 * **Closing is the strict one.** `close` additionally requires zero posted and
 * held balances, no pending adjustment, and no open reconciliation case. The
 * balances are visible here and are checked before the button appears; the
 * other two are not, so a 409 can still come back and is shown as the server's
 * own message rather than being second-guessed.
 */
@Component({
  selector: 'app-wallet-account-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-account-detail.component.html',
  styleUrl: './wallet-account-detail.component.scss',
})
export class WalletAccountDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lifecycleSubmit = createAsyncFormSubmit();
  private readonly adjustmentSubmit = createAsyncFormSubmit();

  readonly permissions = WALLET_PERMISSIONS;
  readonly directions = WalletAdjustmentDirectionValues;
  readonly reasonMaxLength = WALLET_REASON_CODE_MAX_LENGTH;
  readonly noteMaxLength = WALLET_NOTE_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  /** A re-read of the account already on screen dims the body; it never replaces it. */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<WalletAccount | null>(null);
  private readonly publicId = signal<string | null>(null);

  readonly ledgerStatus = signal<PageStatus>('loading');
  readonly ledgerError = signal('errors.generic');
  readonly ledgerPage = signal<Paginated<WalletLedgerEntry> | null>(null);
  private readonly ledgerPageNumber = signal(1);

  readonly statusLabels = translatedComputed(() => accountStatusLabels(this.i18n));
  readonly entryTypeLabelMap = translatedComputed(() => entryTypeLabels(this.i18n));
  readonly directionLabelMap = translatedComputed(() => directionLabels(this.i18n));
  readonly ledgerColumnDefs = translatedComputed(() => ledgerColumns(this.i18n, this.locale));
  readonly dash = translatedComputed(() => this.i18n.instant('wallet.emptyValue'));
  readonly statusVariant = accountStatusVariant;
  readonly entryTypeChipVariant = entryTypeVariant;
  readonly chip = chipValue;

  readonly lifecycleBusy = this.lifecycleSubmit.busy;
  readonly lifecycleError = this.lifecycleSubmit.formError;
  readonly adjustmentBusy = this.adjustmentSubmit.busy;
  readonly adjustmentError = this.adjustmentSubmit.formError;

  readonly pendingAction = signal<LifecycleAction | null>(null);
  readonly adjustOpen = signal(false);

  /** The current status, whichever wire shape it arrived in. */
  readonly statusValue = computed(() => enumValue(this.record()?.status));

  readonly canFreeze = computed(() => canFreezeAccount(this.statusValue()) || (canUnfreezeAccount(this.statusValue()) && !this.record()?.tenant_frozen_at));
  readonly canUnfreeze = computed(() => canUnfreezeAccount(this.statusValue()) && Boolean(this.record()?.tenant_frozen_at));
  readonly canBeginClosing = computed(() => canBeginClosingAccount(this.statusValue()));
  readonly canAbortClosing = computed(() => this.statusValue() === WalletAccountStatus.CLOSING);
  private adjustmentIntent?: { signature: string; key: string };
  readonly canClose = computed(() =>
    canCloseAccount(this.statusValue(), this.record()?.posted_balance, this.record()?.held_balance),
  );

  /** The ledger tab exists only for a role that may read the entries. */
  readonly canReadLedger = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.ledgerShow),
  );

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    ...(this.canReadLedger()
      ? [
          {
            id: 'ledger',
            labelKey: 'wallet.ledger.title',
            icon: 'ri-file-list-3-line',
            count: this.ledgerPage()?.pagination.total ?? null,
          },
        ]
      : []),
  ]);

  readonly balanceRows = computed(() => {
    const account = this.record();
    if (!account) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('wallet.accounts.columns.posted'),
        format: 'money' as const,
        value: formatMoney(account.posted_balance, this.locale, account.currency?.code),
      },
      {
        label: this.i18n.instant('wallet.accounts.columns.held'),
        format: 'money' as const,
        value: formatMoney(account.held_balance, this.locale, account.currency?.code),
      },
      {
        label: this.i18n.instant('wallet.accounts.columns.currency'),
        value: account.currency?.code ?? this.dash(),
      },
    ];
  });

  /** One form for all four moves; the pending action decides the route. */
  readonly lifecycleForm = this.fb.group({
    reason_code: ['', [Validators.required, Validators.maxLength(WALLET_REASON_CODE_MAX_LENGTH)]],
    note: ['', Validators.maxLength(WALLET_NOTE_MAX_LENGTH)],
  });

  /**
   * A proposed adjustment. `amount` is a **positive** decimal string and
   * `direction` carries the sign, and the note is required here even though
   * the lifecycle note is optional.
   */
  readonly adjustmentForm = this.fb.group({
    direction: this.fb.control<WalletAdjustmentDirection>(
      WalletAdjustmentDirection.CREDIT,
      Validators.required,
    ),
    amount: ['', [Validators.required, Validators.pattern(WALLET_AMOUNT_PATTERN)]],
    reason_code: ['', [Validators.required, Validators.maxLength(WALLET_REASON_CODE_MAX_LENGTH)]],
    note: ['', [Validators.required, Validators.maxLength(WALLET_NOTE_MAX_LENGTH)]],
  });

  readonly lifecycleTitleKey = computed(() => {
    switch (this.pendingAction()) {
      case 'freeze':
        return 'wallet.lifecycle.freeze.title';
      case 'unfreeze':
        return 'wallet.lifecycle.unfreeze.title';
      case 'begin-closing':
        return 'wallet.lifecycle.beginClosing.title';
      case 'abort-closing':
        return 'wallet.lifecycle.abortClosing.title';
      case 'close':
        return 'wallet.lifecycle.close.title';
      default:
        return 'wallet.lifecycle.title';
    }
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.cancelLifecycle();
      this.closeAdjust();
      this.adjustmentIntent = undefined;
      this.ledgerPageNumber.set(1);
      this.ledgerPage.set(null);
      this.publicId.set(params.get('id'));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/wallet/accounts']);
  }

  /**
   * A first read replaces the page with the loading block; a re-read of the
   * account already on screen — after a lifecycle move or an adjustment — only
   * dims it, so the balances the operator was reading stay put.
   */
  reload(): void {
    const id = this.publicId();
    if (!id) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.record.set(null);
      return;
    }

    const isRefresh = this.record()?.public_id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showAccount(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (account) => {
          if (id !== this.publicId()) return;
          if (!account) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(account);
          this.status.set('ready');
          if (this.canReadLedger()) {
            this.loadLedger();
          }
        },
        error: (error: ApiError) => {
          if (id !== this.publicId()) return;
          // 404 is "no such account" — including another tenant's, which is
          // indistinguishable from a missing one by design.
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  // ------------------------------------------------------------------
  // Ledger
  // ------------------------------------------------------------------

  applyLedgerPage(event: { page: number; per_page: number }): void {
    this.ledgerPageNumber.set(event.page);
    this.loadLedger();
  }

  retryLedger(): void {
    this.loadLedger();
  }

  // ------------------------------------------------------------------
  // Lifecycle
  // ------------------------------------------------------------------

  startLifecycle(action: LifecycleAction): void {
    this.pendingAction.set(action);
    this.lifecycleForm.reset({ reason_code: '', note: '' });
    this.lifecycleSubmit.setFormError(null);
  }

  cancelLifecycle(): void {
    this.pendingAction.set(null);
    this.lifecycleForm.reset({ reason_code: '', note: '' });
  }

  submitLifecycle(): void {
    const action = this.pendingAction();
    const id = this.publicId();
    if (!action || !id || !this.lifecycleSubmit.begin(this.lifecycleForm)) {
      return;
    }

    const raw = this.lifecycleForm.getRawValue();
    const payload = {
      reason_code: raw.reason_code.trim(),
      note: raw.note.trim() || null,
    };
    const options = formWriteOptions();
    const request =
      action === 'freeze'
        ? this.api.freezeAccount(id, payload, options)
        : action === 'unfreeze'
          ? this.api.unfreezeAccount(id, payload, options)
          : action === 'begin-closing'
            ? this.api.beginClosingAccount(id, payload, options)
            : action === 'abort-closing'
              ? this.api.abortClosingAccount(id, payload, options)
              : this.api.closeAccount(id, payload, options);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.lifecycleSubmit.finish();
        this.toast.success(`wallet.lifecycle.${camelAction(action)}.success`);
        this.cancelLifecycle();
        // The response carries only the new status, so the whole account is
        // re-read rather than patched from a partial.
        this.reload();
      },
      error: (error: ApiError) => {
        // A 409 is the server refusing the transition — for `close` that may
        // be a pending adjustment or an open case, neither of which this page
        // can see. The server's own localized message is the honest answer.
        this.lifecycleSubmit.fail(error, {
          form: this.lifecycleForm,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  // ------------------------------------------------------------------
  // Adjustments
  // ------------------------------------------------------------------

  openAdjust(): void {
    this.adjustOpen.set(true);
  }

  closeAdjust(): void {
    this.adjustOpen.set(false);
    this.adjustmentForm.reset({
      direction: WalletAdjustmentDirection.CREDIT,
      amount: '',
      reason_code: '',
      note: '',
    });
  }

  /**
   * Raises an adjustment; it does **not** move money. Under maker-checker a
   * second operator approves it, so the message says "submitted".
   */
  submitAdjustment(): void {
    const id = this.publicId();
    if (!id || !this.adjustmentSubmit.begin(this.adjustmentForm)) {
      return;
    }

    const raw = this.adjustmentForm.getRawValue();

    const payload = {
      direction: raw.direction,
      amount: raw.amount.trim(),
      reason_code: raw.reason_code.trim(),
      note: raw.note.trim(),
    };
    const signature = JSON.stringify([id, payload]);
    if (this.adjustmentIntent?.signature !== signature) {
      this.adjustmentIntent = { signature, key: newIdempotencyKey() };
    }
    this.api.submitAdjustment(id, payload, { ...formWriteOptions(), idempotencyKey: this.adjustmentIntent.key })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adjustmentIntent = undefined;
          this.adjustmentSubmit.finish();
          this.toast.success('wallet.adjustments.submitted');
          this.closeAdjust();
          this.reload();
        },
        error: (error: ApiError) => {
          this.adjustmentSubmit.fail(error, {
            form: this.adjustmentForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  private loadLedger(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }

    const requestedPage = this.ledgerPageNumber();
    this.ledgerStatus.set('loading');
    this.api
      .listLedger(id, { page: this.ledgerPageNumber() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (id !== this.publicId() || requestedPage !== this.ledgerPageNumber()) return;
          this.ledgerPage.set(page ?? null);
          this.ledgerStatus.set('ready');
        },
        error: (error: ApiError) => {
          if (id !== this.publicId() || requestedPage !== this.ledgerPageNumber()) return;
          this.ledgerError.set(error.message || 'errors.generic');
          this.ledgerStatus.set('error');
        },
      });
  }
}

/** `begin-closing` is a route segment; the i18n keys are camelCase. */
function camelAction(action: LifecycleAction): string {
  if (action === 'abort-closing') return 'abortClosing';
  return action === 'begin-closing' ? 'beginClosing' : action;
}
