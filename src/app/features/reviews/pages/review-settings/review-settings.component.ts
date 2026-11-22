import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { ReviewsApiService } from '../../services/reviews-api.service';

/**
 * The one review setting: whether new reviews publish without moderation.
 *
 * ⚠️ **`GET` and `PUT /review-settings` are the same controller method.** It
 * writes when the verb is `PUT`, then answers the stored value either way — so
 * the response cannot distinguish a save from a read, and **both** verbs need
 * `review_settings.manage`. That means there is no read-only view of this
 * setting: a role either manages it or cannot see it.
 *
 * Turning auto-approve on means reviews reach the storefront unread, which is
 * the whole consequence of this screen, so the copy says it rather than
 * labelling a bare switch.
 */
@Component({
  selector: 'app-review-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './review-settings.component.html',
  styleUrl: './review-settings.component.scss',
})
export class ReviewSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReviewsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');

  readonly form = this.fb.group({
    review_auto_approve: this.fb.control(false),
    review_inbox_invitations: this.fb.control(false),
  });

  constructor() {
    this.reload();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.status.set('loading');
    this.api
      .showSettings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.form.reset({
            review_auto_approve: settings?.review_auto_approve ?? false,
            review_inbox_invitations: settings?.review_inbox_invitations ?? false,
          });
          this.form.markAsPristine();
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.api
      .updateSettings(
        this.form.getRawValue(),
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.submitState.finish();
          this.toast.success('reviews.settings.saved');
          // The response is the stored value, which is also what a plain read
          // returns — so it is applied rather than assumed.
          this.form.reset({
            review_auto_approve: settings?.review_auto_approve ?? false,
            review_inbox_invitations: settings?.review_inbox_invitations ?? false,
          });
          this.form.markAsPristine();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }
}
