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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  LOYALTY_EXPLANATION_MAX_LENGTH,
  LOYALTY_SUSPEND_REASON_MAX_LENGTH,
  LoyaltyAccountDetail,
  canResumeAccount,
  canSuspendAccount,
  isMissingAccount,
} from '@domain/models/loyalty.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import { accountStatusLabels, accountStatusVariant } from '../loyalty-views';

/**
 * One customer's points account: its balances, its status, and the two things
 * an operator can do to it.
 *
 * ⚠️ **An unknown account answers `{}` with a 200, not a 404.** There is
 * nothing to distinguish "no such account" from a successful read of nothing,
 * so `isMissingAccount` treats the absent `public_id` as not-found and the
 * page renders the not-found state.
 *
 * **The detail is narrower than the row that links to it.** The hand-built
 * payload drops `user_id` and the `user`/`tier` relations the list carries and
 * adds `available_points`, so the customer's name is not shown here — it is on
 * the list. Adding it would mean a second call to a route that does not exist.
 *
 * **Suspend and adjust are different grants.** Suspending or resuming is
 * `accounts.manage-status`; proposing a points adjustment is `accounts.adjust`
 * and goes through maker-checker.
 */
@Component({
  selector: 'app-loyalty-account-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntityLinkComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-account-detail.component.html',
  styleUrl: './loyalty-account-detail.component.scss',
})
export class LoyaltyAccountDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(LoyaltyApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly adjustmentSubmit = createAsyncFormSubmit();

  readonly permissions = LOYALTY_PERMISSIONS;
  readonly reasonMaxLength = LOYALTY_SUSPEND_REASON_MAX_LENGTH;
  readonly explanationMaxLength = LOYALTY_EXPLANATION_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  /**
   * Suspending, resuming and proposing an adjustment all re-read the account.
   * That is a refresh of something already on screen, so the body dims rather
   * than collapsing into the loading block.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<LoyaltyAccountDetail | null>(null);
  private readonly publicId = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => accountStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('loyalty.emptyValue'));
  readonly statusVariant = accountStatusVariant;
  readonly canSuspend = canSuspendAccount;
  readonly canResume = canResumeAccount;

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly suspendOpen = signal(false);
  readonly adjustOpen = signal(false);
  readonly adjustmentBusy = this.adjustmentSubmit.busy;
  readonly adjustmentError = this.adjustmentSubmit.formError;

  readonly suspendForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(LOYALTY_SUSPEND_REASON_MAX_LENGTH)]],
  });

  /**
   * A proposed adjustment. `points` is **signed** and `not_in:0` — a negative
   * takes points away — and the idempotency key is minted by the service.
   */
  readonly adjustmentForm = this.fb.group({
    points: this.fb.control<number | null>(null, Validators.required),
    reason_code: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    explanation: ['', [Validators.required, Validators.maxLength(LOYALTY_EXPLANATION_MAX_LENGTH)]],
  });

  readonly balanceRows = computed(() => {
    const account = this.record();
    if (!account) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('loyalty.accounts.columns.balance'),
        value: account.points_balance ?? 0,
      },
      {
        label: this.i18n.instant('loyalty.accounts.columns.reserved'),
        value: account.reserved_points ?? 0,
      },
      {
        // Server-computed: balance minus reserved, not re-derived here.
        label: this.i18n.instant('loyalty.accounts.fields.available'),
        value: account.available_points ?? 0,
      },
      {
        label: this.i18n.instant('loyalty.accounts.columns.lifetime'),
        value: account.lifetime_points_earned ?? 0,
      },
      {
        label: this.i18n.instant('loyalty.accounts.fields.qualifying'),
        value: account.qualifying_points ?? 0,
      },
    ];
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.publicId.set(params.get('id'));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/loyalty/accounts']);
  }

  reload(): void {
    const id = this.publicId();
    if (!id) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.record.set(null);
      return;
    }

    // The account is keyed by its opaque `public_id`, not a numeric id.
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
          // `{}` with a 200 is this route's way of saying "no such account".
          if (isMissingAccount(account)) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.record.set(account ?? null);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.record.set(null);
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  openSuspend(): void {
    this.suspendOpen.set(true);
  }

  closeSuspend(): void {
    this.suspendOpen.set(false);
    this.suspendForm.reset({ reason: '' });
  }

  /** The reason is required and audited — a suspension is not silent. */
  submitSuspend(): void {
    const id = this.publicId();
    this.suspendForm.markAllAsTouched();
    if (!id || this.suspendForm.invalid) {
      return;
    }

    const reason = this.suspendForm.getRawValue().reason.trim();

    this.confirm.run(
      {
        title: 'loyalty.accounts.suspend.title',
        body: 'loyalty.accounts.suspend.prompt',
        confirmLabel: 'loyalty.accounts.suspend.confirm',
        destructive: true,
      },
      () => this.api.suspendAccount(id, { reason }, formWriteOptions()),
      {
        success: 'loyalty.accounts.suspend.success',
        onSuccess: () => {
          this.closeSuspend();
          this.reload();
        },
      },
    );
  }

  confirmResume(): void {
    const id = this.publicId();
    if (!id) {
      return;
    }

    this.confirm.run(
      {
        title: 'loyalty.accounts.resume.title',
        body: 'loyalty.accounts.resume.prompt',
        confirmLabel: 'loyalty.accounts.resume.confirm',
        destructive: false,
      },
      () => this.api.resumeAccount(id),
      { success: 'loyalty.accounts.resume.success', onSuccess: () => this.reload() },
    );
  }

  openAdjust(): void {
    this.adjustOpen.set(true);
  }

  closeAdjust(): void {
    this.adjustOpen.set(false);
    this.adjustmentForm.reset({ points: null, reason_code: 1, explanation: '' });
  }

  /**
   * Proposes an adjustment; it does **not** post points. Under maker-checker
   * it waits for a second operator, so the success message says "submitted",
   * not "applied".
   */
  submitAdjustment(): void {
    const id = this.publicId();
    if (!id || !this.adjustmentSubmit.begin(this.adjustmentForm)) {
      return;
    }

    const raw = this.adjustmentForm.getRawValue();
    if (raw.points === null || raw.points === 0) {
      this.adjustmentSubmit.setFormError('loyalty.adjustments.errors.pointsNonZero');
      return;
    }

    this.api
      .submitAdjustment(
        id,
        {
          points: raw.points,
          reason_code: raw.reason_code,
          explanation: raw.explanation.trim(),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adjustmentSubmit.finish();
          this.toast.success('loyalty.adjustments.submitted');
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
}
