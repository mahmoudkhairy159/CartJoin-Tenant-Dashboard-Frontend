import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  WEBHOOK_SUBSCRIBABLE_EVENTS,
  WEBHOOK_URL_MAX_LENGTH,
  Webhook,
} from '@domain/models/webhook.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { WebhooksApiService } from '../../services/webhooks-api.service';

/**
 * Create or edit one webhook subscription.
 *
 * **The URL must be https**, and it additionally passes
 * `SubscriberUrlValidator`, which rejects private, loopback and
 * link-local hosts. Both failures come back on the `url` key, so the field
 * shows the server's own message rather than the form guessing the rule.
 *
 * **At least one event is required** (`events` is `array|min:1`), and each one
 * must be in `WebhookEventCatalog::SUBSCRIBABLE` — a list nothing on this API
 * exposes, so it is carried in the domain model and rendered as checkboxes
 * rather than as free text an operator could get wrong.
 *
 * ⚠️ **Creating answers the signing secret, once.** It appears in no other
 * response, so a new subscription hands the caller straight to the detail page
 * with the secret to copy; losing it means rotating.
 *
 * `secret`, `tenant_id`, `blocked_at` and `failure_started_at` are all
 * `prohibited` — sending any of them is a 422 — so none is a field here.
 */
@Component({
  selector: 'app-webhook-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './webhook-form.component.html',
  styleUrl: './webhook-form.component.scss',
})
export class WebhookFormComponent implements CanLeaveWithUnsavedChanges {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly urlMaxLength = WEBHOOK_URL_MAX_LENGTH;
  readonly events = WEBHOOK_SUBSCRIBABLE_EVENTS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly recordId = signal<number | null>(null);
  /** Selected events, held outside the form: `events` is an array, not a control. */
  private readonly selectedEvents = signal<readonly string[]>([]);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'webhooks.form.createTitle' : 'webhooks.form.editTitle',
  );
  readonly selected = computed(() => new Set(this.selectedEvents()));
  readonly hasEvents = computed(() => this.selectedEvents().length > 0);

  readonly form = this.fb.group({
    url: [
      '',
      [Validators.required, Validators.maxLength(WEBHOOK_URL_MAX_LENGTH), httpsUrlValidator],
    ],
    is_active: this.fb.control(true),
  });

  urlError(): string | null {
    const url = this.form.controls.url;
    return url.touched && url.hasError('https')
      ? 'webhooks.form.hints.url'
      : fieldError(url);
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/webhooks']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (webhook) => {
          if (!webhook) {
            this.status.set('not-found');
            return;
          }
          this.patch(webhook);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  isSelected(event: string): boolean {
    return this.selected().has(event);
  }

  toggleEvent(event: string, checked: boolean): void {
    this.selectedEvents.update((current) =>
      checked ? [...current, event] : current.filter((value) => value !== event),
    );
    this.form.markAsDirty();
    this.submitState.setFormError(null);
  }

  submit(): void {
    if (this.isCreateMode() && this.access.reason('tenant.webhooks.create')) return;
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    // `events` is `array|min:1`, so an empty selection is a 422 on a key with
    // no control to attach it to. Refuse it here instead.
    if (!this.hasEvents()) {
      this.submitState.finish();
      this.submitState.setFormError('webhooks.form.errors.noEvents');
      return;
    }

    const raw = this.form.getRawValue();
    const events = [...this.selectedEvents()];
    const isActive = (raw.is_active ? 1 : 0) as 0 | 1;
    const id = this.recordId();

    if (id === null) {
      this.api
        .createRecord({ url: raw.url.trim(), events, is_active: isActive }, formWriteOptions())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (created) => {
            this.submitState.finish();
            this.form.markAsPristine();
            this.toast.success('webhooks.created');
            // The secret is in this response and nowhere else, so it is handed
            // to the detail page rather than dropped on navigation.
            void this.router.navigate(['/webhooks', created?.webhook.id], {
              state: { secret: created?.secret ?? null },
            });
          },
          error: (error: ApiError) => this.handleSaveError(error),
        });
      return;
    }

    this.api
      .updateRecord(id, { url: raw.url.trim(), events, is_active: isActive }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('webhooks.updated');
          void this.router.navigate(['/webhooks', id]);
        },
        error: (error: ApiError) => this.handleSaveError(error),
      });
  }

  private handleSaveError(error: ApiError): void {
        const reason = planErrorKey(error);
        if (reason) this.access.refresh();
        error = { ...error, message: reason ?? error.message };
    this.submitState.fail(error, { form: this.form });
    focusFirstInvalidControl(this.form, this.host.nativeElement);
  }

  private patch(webhook: Webhook): void {
    this.form.patchValue({
      url: webhook.url ?? '',
      is_active: webhook.is_active === 1,
    });
    this.selectedEvents.set([...webhook.events]);
    this.form.markAsPristine();
  }
}

/**
 * `url:https` client-side, so the obvious mistake is caught before a round
 * trip. The host rules — no private, loopback or link-local addresses — are
 * only knowable server-side and are reported on this same control.
 */
function httpsUrlValidator(control: { value: string }): { https: true } | null {
  const value = (control.value ?? '').trim();
  if (value === '') {
    return null;
  }

  try {
    return new URL(value).protocol === 'https:' ? null : { https: true };
  } catch {
    return { https: true };
  }
}
