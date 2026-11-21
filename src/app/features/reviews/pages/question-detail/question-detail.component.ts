import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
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
  QUESTION_ANSWER_MAX_LENGTH,
  ProductQuestion,
  canPublishQuestion,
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
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import { questionStatusLabels, questionStatusVariant } from '../review-views';

/**
 * One product question, its answers, and the two things the store can do.
 *
 * **Publishing is what puts the question on the storefront**, and it is gated
 * by `reviews.approve` — the review key, reused. Answering is
 * `reviews.respond`. Neither has a key of its own.
 *
 * Answering answers only the new answer's id, so the page re-reads the
 * question to show it in context.
 */
@Component({
  selector: 'app-question-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    RelativeDateComponent,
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
  templateUrl: './question-detail.component.html',
  styleUrl: './question-detail.component.scss',
})
export class QuestionDetailComponent {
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
  private readonly answerSubmit = createAsyncFormSubmit();

  readonly permissions = REVIEW_PERMISSIONS;
  readonly answerMaxLength = QUESTION_ANSWER_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ProductQuestion | null>(null);
  /**
   * A refetch of a question already on screen — after approving, rejecting or
   * replying. Kept apart from `status`, which would swap the whole page for a
   * loading block and throw the moderator back to the top after every
   * decision.
   */
  readonly refreshing = signal(false);
  private readonly recordId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => questionStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('reviews.emptyValue'));
  readonly statusVariant = questionStatusVariant;

  readonly answerBusy = this.answerSubmit.busy;
  readonly answerError = this.answerSubmit.formError;
  readonly answerOpen = signal(false);

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly canPublish = computed(() => canPublishQuestion(this.record()?.status ?? null));

  readonly answerForm = this.fb.group({
    answer: ['', [Validators.required, Validators.maxLength(QUESTION_ANSWER_MAX_LENGTH)]],
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/questions']);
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
      .showQuestion(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (question) => {
          if (!question) {
            this.status.set('not-found');
            return;
          }
          this.record.set(question);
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

  openAnswer(): void {
    this.answerOpen.set(true);
    this.answerSubmit.setFormError(null);
  }

  closeAnswer(): void {
    this.answerOpen.set(false);
    this.answerForm.reset({ answer: '' });
  }

  confirmPublish(): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'reviews.questions.publish.title',
        body: 'reviews.questions.publish.prompt',
        confirmLabel: 'reviews.questions.publish.confirm',
        destructive: false,
      },
      () => this.api.publishQuestion(id),
      {
        success: 'reviews.questions.publish.success',
        onSuccess: (updated) => {
          if (updated) {
            this.record.set(updated);
          } else {
            this.reload();
          }
        },
      },
    );
  }

  submitAnswer(): void {
    if (this.access.reason('tenant.questions.answer')) return;
    const id = this.recordId();
    if (id === null || !this.answerSubmit.begin(this.answerForm)) {
      return;
    }

    this.api
      .answerQuestion(
        id,
        { answer: this.answerForm.getRawValue().answer.trim() },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.answerSubmit.finish();
          this.toast.success('reviews.questions.answer.success');
          this.closeAnswer();
          // The route answers only the new answer's id, so the question is
          // re-read to show it alongside the others.
          this.reload();
        },
        error: (error: ApiError) =>
          this.answerSubmit.fail({ ...error, message: planErrorKey(error) ?? error.message }, {
            form: this.answerForm,
            defaultMessage: 'errors.generic',
          }),
      });
  }
}
