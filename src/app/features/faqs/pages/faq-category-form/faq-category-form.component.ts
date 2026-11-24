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
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  FAQ_CATEGORY_NAME_MAX_LENGTH,
  FAQ_SORT_ORDER_MIN,
  FaqCategory,
  faqTranslation,
} from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { FaqCategoriesApiService } from '../../services/faqs-api.service';

/**
 * Create or edit a FAQ category.
 *
 * A category translates only its name — the slug is derived server-side and is
 * never submitted — so this uses the shared locale-tab control rather than the
 * side-by-side layout the FAQ itself needs for its rich-text answers.
 *
 * Both locales are required, matching `StoreFaqCategoryRequest`, which loops
 * over every supported language.
 */
@Component({
  selector: 'app-faq-category-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
    TranslatableInputComponent,
  ],
  templateUrl: './faq-category-form.component.html',
  styleUrl: './faq-category-form.component.scss',
})
export class FaqCategoryFormComponent implements CanLeaveWithUnsavedChanges {
  readonly isGeneral = signal(false);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly sortOrderMin = FAQ_SORT_ORDER_MIN;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly recordId = signal<number | null>(null);
  /** Server-derived; shown read-only on edit so it is not mistaken for input. */

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'faqCategories.form.createTitle' : 'faqCategories.form.editTitle',
  );

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('faqCategories.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('faqCategories.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('faqCategories.columns.name'),
      required: true,
    },
  ]);

  readonly form = this.fb.group({
    sort_order: this.fb.control<number | null>(null, Validators.min(FAQ_SORT_ORDER_MIN)),
    is_active: this.fb.control(false),
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(FAQ_CATEGORY_NAME_MAX_LENGTH)]],
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(FAQ_CATEGORY_NAME_MAX_LENGTH)]],
    }),
  });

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
    void this.router.navigate(['/faq-categories']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.isGeneral.set(false);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (category) => {
          if (!category) {
            this.status.set('not-found');
            return;
          }
          this.patch(category);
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

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload = {
      ...(raw.sort_order === null ? {} : { sort_order: raw.sort_order }),
      is_active: (raw.is_active ? 1 : 0) as 0 | 1,
      en: { name: raw.en.name.trim() },
      ar: { name: raw.ar.name.trim() },
    };

    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'faqCategories.created' : 'faqCategories.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private patch(category: FaqCategory): void {
    this.isGeneral.set(category.is_general === true);
    const en = faqTranslation(category.translations, 'en');
    const ar = faqTranslation(category.translations, 'ar');

    this.form.patchValue({
      sort_order: category.sort_order,
      is_active: category.is_active === 1,
      en: { name: en.name ?? '' },
      ar: { name: ar.name ?? '' },
    });
    this.form.markAsPristine();
  }
}
