import { RowActionComponent } from '@shared/components/row-action/row-action.component';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  LOYALTY_DECISION_NOTE_MAX_LENGTH,
  LoyaltyAdjustment,
  canDecideAdjustment,
  isOwnAdjustment,
} from '@domain/models/loyalty.model';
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
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ListPageController } from '@shared/utils/list-page';
import {
  LOYALTY_ADJUSTMENT_FILTER_SPEC,
  LOYALTY_PAGE_SIZE_OPTIONS,
  LoyaltyAdjustmentFilters,
} from '../../models/loyalty-filters.model';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import {
  adjustmentColumns,
  adjustmentFilters,
  adjustmentStatusLabels,
  adjustmentStatusVariant,
  signedPoints,
} from '../loyalty-views';

/**
 * The maker-checker queue: points adjustments waiting on a second operator.
 *
 * ⚠️ **Deciding requires the operator's own password.**
 * `DecideAdjustmentRequest` validates it with `current_password:tenant-api` —
 * a step-up re-authentication, because approving moves points. The field lives
 * in a form that is created when a decision starts and cleared the moment it
 * finishes; the value is never stored, cached or logged by this client.
 *
 * **Self-approval is refused by the service**, whatever the role holds, so the
 * decision controls are hidden on one's own request rather than offered and
 * then rejected.
 *
 * **Reading this queue and proposing an adjustment are one grant**
 * (`accounts.adjust`); deciding is a second one
 * (`accounts.approve-large-adjustment`).
 */
@Component({
  selector: 'app-loyalty-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    BidiTranslateComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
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
    PasswordFieldComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-adjustment-list.component.html',
  styleUrl: './loyalty-adjustment-list.component.scss',
})
export class LoyaltyAdjustmentListComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(LoyaltyApiService);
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

  readonly permissions = LOYALTY_PERMISSIONS;
  readonly noteMaxLength = LOYALTY_DECISION_NOTE_MAX_LENGTH;
  readonly pageSizeOptions = LOYALTY_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<LoyaltyAdjustment, LoyaltyAdjustmentFilters>;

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
  readonly statusVariant = adjustmentStatusVariant;
  readonly points = signedPoints;

  /** The request currently being decided, and which way. */
  readonly decision = signal<{ row: LoyaltyAdjustment; verdict: 'approve' | 'reject' } | null>(
    null,
  );
  readonly decisionBusy = this.decisionSubmit.busy;
  readonly decisionError = this.decisionSubmit.formError;

  readonly decisionTitleKey = computed(() =>
    this.decision()?.verdict === 'reject'
      ? 'loyalty.adjustments.reject.title'
      : 'loyalty.adjustments.approve.title',
  );

  readonly decisionForm = this.fb.group({
    decision_note: [
      '',
      [Validators.required, Validators.maxLength(LOYALTY_DECISION_NOTE_MAX_LENGTH)],
    ],
    password: ['', Validators.required],
  });

  ngOnInit(): void {
    this.list = new ListPageController<LoyaltyAdjustment, LoyaltyAdjustmentFilters>(
      {
        filters: LOYALTY_ADJUSTMENT_FILTER_SPEC,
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

  /** Direction, for colour only — the sign itself is in the rendered value. */
  pointsClass(points: number): string {
    return points < 0 ? 'loyalty-list__negative' : 'loyalty-list__positive';
  }

  accountLink(row: LoyaltyAdjustment): (string | number)[] | null {
    const accountId = row.loyalty_account?.public_id;
    return accountId ? ['/loyalty/accounts', accountId] : null;
  }

  canDecide(row: LoyaltyAdjustment): boolean {
    return (
      canDecideAdjustment(typeof row.status === 'number' ? row.status : null) &&
      // The maker may never be the checker; the service refuses it outright.
      !isOwnAdjustment(row, this.session.tenantAdmin()?.id ?? null)
    );
  }

  startDecision(row: LoyaltyAdjustment, verdict: 'approve' | 'reject'): void {
    this.decision.set({ row, verdict });
    afterNextRender(() => this.revealDecisionForm(), { injector: this.injector });
    this.resetDecisionForm();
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
    this.resetDecisionForm();
  }

  submitDecision(): void {
    const pending = this.decision();
    if (!pending || !this.decisionSubmit.begin(this.decisionForm)) {
      return;
    }

    const raw = this.decisionForm.getRawValue();
    const payload = { decision_note: raw.decision_note.trim(), password: raw.password };
    const request =
      pending.verdict === 'approve'
        ? this.api.approveAdjustment(pending.row.public_id, payload, formWriteOptions())
        : this.api.rejectAdjustment(pending.row.public_id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.decisionSubmit.finish();
        this.toast.success(
          pending.verdict === 'approve'
            ? 'loyalty.adjustments.approve.success'
            : 'loyalty.adjustments.reject.success',
        );
        this.cancelDecision();
        this.list.retry();
      },
      error: (error: ApiError) => {
        // The password is dropped even on failure: a retry re-types it rather
        // than leaving a credential sitting in a form control.
        this.decisionForm.controls.password.reset('');
        this.decisionSubmit.fail(error, {
          form: this.decisionForm,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  private resetDecisionForm(): void {
    this.decisionForm.reset({ decision_note: '', password: '' });
    this.decisionSubmit.setFormError(null);
  }
}
