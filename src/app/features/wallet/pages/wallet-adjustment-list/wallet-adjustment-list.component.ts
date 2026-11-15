import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { WalletAdjustmentDirection } from '@domain/enums/wallet-adjustment-direction';
import {
  WALLET_DECISION_NOTE_MAX_LENGTH,
  WalletAdjustment,
  canDecideAdjustment,
  enumValue,
  isOwnAdjustment,
} from '@domain/models/wallet.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ListPageController } from '@shared/utils/list-page';
import {
  WALLET_ADJUSTMENT_FILTER_SPEC,
  WalletAdjustmentFilters,
} from '../../models/wallet-filters.model';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import {
  adjustmentColumns,
  adjustmentFilters,
  adjustmentStatusLabels,
  adjustmentStatusVariant,
  chipValue,
  directionLabels,
  directionVariant,
} from '../wallet-views';

/**
 * The maker-checker queue: wallet adjustments waiting on a second operator.
 *
 * **Reading this queue is `adjustments.approve`**, not `adjustments.request` —
 * so a role that may raise an adjustment cannot necessarily see the list of
 * them. That is the opposite of loyalty, where one key covers both.
 *
 * **Approve and reject are separate keys**, so each button is gated on its own.
 *
 * **Self-approval is refused with a 403**, whatever the role holds, so the
 * decision controls are hidden on one's own request rather than offered and
 * then rejected. The server enforces it regardless.
 *
 * Unlike loyalty, a decision needs only a note — there is no password step-up
 * on this module.
 */
@Component({
  selector: 'app-wallet-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    MoneyPipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-adjustment-list.component.html',
  styleUrl: './wallet-adjustment-list.component.scss',
})
export class WalletAdjustmentListComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private readonly decisionFormHost = viewChild<ElementRef<HTMLElement>>('decisionFormHost');
  private readonly locale = inject(LOCALE_ID);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly decisionSubmit = createAsyncFormSubmit();

  readonly permissions = WALLET_PERMISSIONS;
  readonly noteMaxLength = WALLET_DECISION_NOTE_MAX_LENGTH;

  private list!: ListPageController<WalletAdjustment, WalletAdjustmentFilters>;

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

  readonly columns = translatedComputed(() => adjustmentColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => adjustmentFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => adjustmentStatusLabels(this.i18n));
  readonly directionLabelMap = translatedComputed(() => directionLabels(this.i18n));
  readonly statusVariant = adjustmentStatusVariant;
  readonly directionChipVariant = directionVariant;
  readonly chip = chipValue;

  readonly decision = signal<{ row: WalletAdjustment; verdict: 'approve' | 'reject' } | null>(null);
  readonly decisionBusy = this.decisionSubmit.busy;
  readonly decisionError = this.decisionSubmit.formError;

  readonly decisionTitleKey = computed(() =>
    this.decision()?.verdict === 'reject'
      ? 'wallet.adjustments.reject.title'
      : 'wallet.adjustments.approve.title',
  );

  readonly decisionForm = this.fb.group({
    decision_note: [
      '',
      [Validators.required, Validators.maxLength(WALLET_DECISION_NOTE_MAX_LENGTH)],
    ],
  });

  ngOnInit(): void {
    this.list = new ListPageController<WalletAdjustment, WalletAdjustmentFilters>(
      {
        filters: WALLET_ADJUSTMENT_FILTER_SPEC,
        fetch: (query) => this.api.listAdjustments(query),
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

  accountLink(row: WalletAdjustment): (string | number)[] | null {
    const accountId = row.wallet_account?.public_id;
    return accountId ? ['/wallet/accounts', accountId] : null;
  }

  /** Direction, for colour only — the sign is rendered beside the amount. */
  directionClass(row: WalletAdjustment): string {
    return this.isDebit(row) ? 'wallet-list__negative' : 'wallet-list__positive';
  }

  /** The amount is always positive, so the direction is what carries the sign. */
  isDebit(row: WalletAdjustment): boolean {
    return enumValue(row.direction) === WalletAdjustmentDirection.DEBIT;
  }

  canDecide(row: WalletAdjustment): boolean {
    return (
      canDecideAdjustment(enumValue(row.status)) &&
      // The maker may never be the checker; the service refuses it with a 403.
      !isOwnAdjustment(row, this.session.tenantAdmin()?.id ?? null)
    );
  }

  startDecision(row: WalletAdjustment, verdict: 'approve' | 'reject'): void {
    this.decision.set({ row, verdict });
    afterNextRender(() => this.revealDecisionForm(), { injector: this.injector });
    this.decisionForm.reset({ decision_note: '' });
    this.decisionSubmit.setFormError(null);
  }

  /**
   * The decision form renders below the table, often off-screen. Once it is in
   * the DOM, bring it into view and put the caret in its first field.
   */
  private revealDecisionForm(): void {
    const host = this.decisionFormHost()?.nativeElement;
    if (!host) {
      return;
    }
    if (typeof host.scrollIntoView === 'function') {
      host.scrollIntoView({ block: 'center' });
    }
    host.querySelector<HTMLElement>('input, textarea, select')?.focus();
  }

  cancelDecision(): void {
    this.decision.set(null);
    this.decisionForm.reset({ decision_note: '' });
  }

  submitDecision(): void {
    const pending = this.decision();
    if (!pending || !this.decisionSubmit.begin(this.decisionForm)) {
      return;
    }

    const payload = { decision_note: this.decisionForm.getRawValue().decision_note.trim() };
    const request =
      pending.verdict === 'approve'
        ? this.api.approveAdjustment(pending.row.public_id, payload, formWriteOptions())
        : this.api.rejectAdjustment(pending.row.public_id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.decisionSubmit.finish();
        this.toast.success(
          pending.verdict === 'approve'
            ? 'wallet.adjustments.approve.success'
            : 'wallet.adjustments.reject.success',
        );
        this.cancelDecision();
        this.list.retry();
      },
      error: (error: ApiError) => {
        // 403 here is the self-approval guard, not a missing permission, and
        // 409 is a request that stopped being pending while the form was open.
        this.decisionSubmit.fail(error, {
          form: this.decisionForm,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }
}
