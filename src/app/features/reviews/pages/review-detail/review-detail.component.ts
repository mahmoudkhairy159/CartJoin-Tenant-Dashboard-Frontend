import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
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
import { finalize } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  REVIEW_BODY_MAX_LENGTH,
  REVIEW_REASON_MAX_LENGTH,
  Review,
  canModerateReview,
  canRejectReview,
  canRespondToReview,
  reviewImageUrl,
} from '@domain/models/review.model';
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
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { morphActorKind } from '@shared/utils/morph-actor';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import { ratingStars, reviewStatusLabels, reviewStatusVariant } from '../review-views';

/**
 * One review: what the shopper wrote, and the three things the store can do.
 *
 * **Approve, reject and respond are three separate keys**, so each control
 * gates itself. Decisions apply to the reviewed revision and are recorded
 * in the staff moderation history.
 *
 * Replying answers only the new reply's id, so the page re-reads the review to
 * show it.
 */
@Component({
  selector: 'app-review-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    PlanActionStatusComponent,
    RelativeDateComponent,
    BidiTranslateComponent,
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
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './review-detail.component.html',
  styleUrl: './review-detail.component.scss',
})
export class ReviewDetailComponent {
  protected readonly imageUrl = reviewImageUrl;
  readonly access = inject(TenantFeatureAccessStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private readonly confirm = createConfirmAction();
  private readonly actionSubmit = createAsyncFormSubmit();

  readonly permissions = REVIEW_PERMISSIONS;
  readonly reasonMaxLength = REVIEW_REASON_MAX_LENGTH;
  readonly bodyMaxLength = REVIEW_BODY_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Review | null>(null);
  /**
   * A refetch of a review already on screen — after approving, rejecting or
   * replying. Kept apart from `status`, which would swap the whole page for a
   * loading block and throw the moderator back to the top after every
   * decision.
   */
  readonly refreshing = signal(false);
  private readonly recordId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('reviews.emptyValue'));
  readonly statusVariant = reviewStatusVariant;
  readonly stars = ratingStars;

  moderationActor(type: string | null): string {
    return 'reviews.history.actors.' + (morphActorKind(type) ?? 'unknown');
  }

  readonly actionBusy = this.actionSubmit.busy;
  readonly actionError = this.actionSubmit.formError;
  readonly pendingAction = signal<'reject' | 'respond' | null>(null);

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly canModerate = computed(() => canModerateReview(this.record()?.status ?? null));
  readonly canReject = computed(() => canRejectReview(this.record()?.status ?? null));
  readonly canRespond = computed(() => canRespondToReview(this.record()?.status ?? null));

  readonly detailRows = computed(() => {
    const review = this.record();
    if (!review) {
      return [];
    }

    return [
      { label: this.i18n.instant('reviews.columns.rating'), value: ratingStars(review.rating) },
      {
        label: this.i18n.instant('reviews.columns.verified'),
        value: this.i18n.instant(
          review.is_verified_purchase ? 'reviews.verified' : 'reviews.unverified',
        ),
      },
      {
        label: this.i18n.instant('reviews.fields.helpful'),
        value: review.helpful_count,
      },
      {
        label: this.i18n.instant('reviews.columns.submittedAt'),
        format: 'date' as const,
        value: review.created_at ?? this.dash(),
      },
    ];
  });

  readonly rejectForm = this.fb.group({
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(REVIEW_REASON_MAX_LENGTH)]],
  });

  readonly respondForm = this.fb.group({
    body: ['', [Validators.required, Validators.maxLength(REVIEW_BODY_MAX_LENGTH)]],
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      if (id !== this.recordId()) {
        this.record.set(null);
        this.cancelAction();
        this.rejectForm.reset();
      }
      this.recordId.set(id);
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/reviews']);
  }

  reload(): void {
    this.recordRead?.unsubscribe();
    const id = this.recordId();
    if (id === null) {
      this.status.set('not-found');
      return;
    }

    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.record() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showReview(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (review) => {
          if (!review) {
            this.status.set('not-found');
            return;
          }
          this.record.set(review);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  startAction(action: 'reject' | 'respond'): void {
    this.pendingAction.set(action);
    this.actionSubmit.setFormError(null);
  }

  cancelAction(): void {
    this.pendingAction.set(null);
    this.actionSubmit.setFormError(null);
  }

  confirmApprove(): void {
    const review = this.record();
    if (!review || !this.canModerate() || !Number.isInteger(review.revision)) {
      return;
    }

    this.confirm.run(
      {
        title: 'reviews.approve.title',
        body: 'reviews.approve.prompt',
        confirmLabel: 'reviews.approve.confirm',
        destructive: false,
      },
      () => this.api.approveReview(review.id, review.revision),
      {
        success: 'reviews.approve.success',
        onSuccess: () => this.reload(),
        onError: (error) => {
          if (error.statusCode === 409) this.reload();
          return false;
        },
      },
    );
  }

  submitReject(): void {
    const review = this.record();
    if (!review || !this.canReject() || !Number.isInteger(review.revision)
        || !this.actionSubmit.begin(this.rejectForm)) {
      return;
    }

    this.api
      .rejectReview(review.id, {
        expected_revision: review.revision,
        reason: this.rejectForm.getRawValue().reason.trim(),
      }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionSubmit.finish();
          this.toast.success('reviews.reject.success');
          this.cancelAction();
          this.rejectForm.reset();
          this.reload();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 409) this.reload();
          this.actionSubmit.fail(error, {
            form: this.rejectForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  submitRespond(): void {
    if (this.access.reason('tenant.reviews.respond')) return;
    const id = this.recordId();
    if (id === null || !this.actionSubmit.begin(this.respondForm)) {
      return;
    }

    this.api
      .respondToReview(id, { body: this.respondForm.getRawValue().body.trim() }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionSubmit.finish();
          this.toast.success('reviews.respond.success');
          this.cancelAction();
          this.respondForm.reset({ body: '' });
          // The route answers only the new reply's id, so the review is
          // re-read to show it in context.
          this.reload();
        },
        error: (error: ApiError) =>
          this.actionSubmit.fail({ ...error, message: planErrorKey(error) ?? error.message }, {
            form: this.respondForm,
            defaultMessage: 'errors.generic',
          }),
      });
  }
}
