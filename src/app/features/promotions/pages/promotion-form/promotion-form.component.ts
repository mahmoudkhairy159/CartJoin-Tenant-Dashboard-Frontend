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
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { JsonValueEditorComponent } from '@cartjoin/dashboard-core/json-value-editor';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PromotionStatus } from '@domain/enums/promotion-status';
import {
  PROMOTION_UPDATABLE_STATUSES,
  Promotion,
  PromotionPayload,
  PromotionSettings,
} from '@domain/models/promotion.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { toBackendDateTime, toDateTimeInputValue } from '@shared/forms/date-time-input';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PromotionsApiService } from '../../services/promotions-api.service';
import { PROMOTION_PERMISSIONS } from '../../promotions.permissions';
import { promotionStatusLabels } from '../promotion-views';

type RuleGroup = FormGroup<{
  condition_type: FormControl<string>;
  payload_json: FormControl<PromotionSettings>;
}>;

type RewardGroup = FormGroup<{
  reward_type: FormControl<string>;
  payload_json: FormControl<PromotionSettings>;
}>;

/**
 * Create or edit a promotion.
 *
 * Preserve the original payload and wire names when editing existing campaigns.
 */
@Component({
  selector: 'app-promotion-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateTimeFieldComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    JsonValueEditorComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './promotion-form.component.html',
  styleUrl: './promotion-form.component.scss',
})
export class PromotionFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PromotionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = PROMOTION_PERMISSIONS;
  readonly updatableStatuses = PROMOTION_UPDATABLE_STATUSES;
  readonly entryFieldError = fieldError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly promotionId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.promotionId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'promotions.form.createTitle' : 'promotions.form.editTitle',
  );

  readonly statusLabels = translatedComputed(() => promotionStatusLabels(this.i18n));

  readonly form = this.fb.group(
    {
      name: ['', [Validators.required, Validators.maxLength(255)]],
      type: ['', [Validators.required, Validators.maxLength(100)]],
      // Create-only value; on edit the control is enabled with the three
      // statuses the update request accepts.
      status: this.fb.control<PromotionStatus>(PromotionStatus.DRAFT),
      priority: this.fb.control<number | null>(null, Validators.min(0)),
      is_stackable: this.fb.control(false),
      starts_at: this.fb.control<string>(''),
      ends_at: this.fb.control<string>(''),
      rules: this.fb.array<RuleGroup>([]),
      rewards: this.fb.array<RewardGroup>([]),
    },
    // `after_or_equal:starts_at` server-side, so equal timestamps are fine.
    { validators: dateRangeValidator('starts_at', 'ends_at', { allowEqual: true }) },
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.promotionId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  get rules() {
    return this.form.controls.rules;
  }

  get rewards() {
    return this.form.controls.rewards;
  }

  addRule(): void {
    this.rules.push(this.ruleGroup());
    this.form.markAsDirty();
  }

  removeRule(index: number): void {
    this.rules.removeAt(index);
    this.form.markAsDirty();
  }

  addReward(): void {
    this.rewards.push(this.rewardGroup());
    this.form.markAsDirty();
  }

  removeReward(index: number): void {
    this.rewards.removeAt(index);
    this.form.markAsDirty();
  }

  hasDateRangeError(): boolean {
    return (
      this.form.hasError('dateRange') &&
      (this.form.controls.starts_at.touched || this.form.controls.ends_at.touched)
    );
  }

  reload(): void {
    const id = this.promotionId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/promotions']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.promotionId();

    const payload: PromotionPayload = {
      name: raw.name.trim(),
      type: raw.type.trim(),
      // Create accepts only DRAFT, so the control's value is only meaningful
      // on edit; sending anything else on create is a 422.
      status: id === null ? PromotionStatus.DRAFT : raw.status,
      priority: raw.priority,
      is_stackable: raw.is_stackable,
      starts_at: toBackendDateTime(raw.starts_at),
      ends_at: toBackendDateTime(raw.ends_at),
      rules: raw.rules.map((entry) => ({
        condition_type: entry.condition_type.trim(),
        payload_json: entry.payload_json,
      })),
      rewards: raw.rewards.map((entry) => ({
        reward_type: entry.reward_type.trim(),
        payload_json: entry.payload_json,
      })),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'promotions.form.created' : 'promotions.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        const failure = this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
        if (failure.mappedFieldErrors.length) {
          focusFirstInvalidControl(this.form, this.host.nativeElement);
        }
      },
    });
  }

  private ruleGroup(conditionType = '', payload: PromotionSettings = null): RuleGroup {
    return this.fb.group({
      condition_type: this.fb.control(conditionType, [
        Validators.required,
        Validators.maxLength(100),
      ]),
      payload_json: new FormControl<PromotionSettings>(payload),
    });
  }

  private rewardGroup(rewardType = '', payload: PromotionSettings = null): RewardGroup {
    return this.fb.group({
      reward_type: this.fb.control(rewardType, [Validators.required, Validators.maxLength(100)]),
      payload_json: new FormControl<PromotionSettings>(payload),
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(
        tap((promotion) => {
          if (!promotion) {
            this.status.set('not-found');
            return;
          }
          this.patch(promotion);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(promotion: Promotion): void {
    this.form.patchValue({
      name: promotion.name,
      type: promotion.type,
      // An active promotion's status cannot be resent as-is, so the control
      // falls back to draft; the operator ends or cancels it explicitly.
      status: PROMOTION_UPDATABLE_STATUSES.includes(promotion.status as PromotionStatus)
        ? (promotion.status as PromotionStatus)
        : PromotionStatus.DRAFT,
      priority: promotion.priority,
      is_stackable: promotion.is_stackable,
      starts_at: toDateTimeInputValue(promotion.starts_at),
      ends_at: toDateTimeInputValue(promotion.ends_at),
    });

    this.rules.clear();
    for (const rule of promotion.rules ?? []) {
      this.rules.push(this.ruleGroup(rule.condition_type, rule.payload_json));
    }

    this.rewards.clear();
    for (const reward of promotion.rewards ?? []) {
      this.rewards.push(this.rewardGroup(reward.reward_type, reward.payload_json));
    }

    this.form.markAsPristine();
  }
}
