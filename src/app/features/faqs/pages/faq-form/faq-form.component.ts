import { DropdownOption } from '@domain/models/dropdown-option.model';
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
  FAQ_QUESTION_MAX_LENGTH,
  FAQ_SORT_ORDER_MIN,
  Faq,
  faqTranslation,
} from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { RichTextInputComponent } from '@shared/components/rich-text-input/rich-text-input.component';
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
import { FaqCategoriesApiService, FaqsApiService } from '../../services/faqs-api.service';

/**
 * Create or edit one FAQ.
 *
 * **Both locales are required.** `StoreFaqRequest` loops over every supported
 * language and marks `question` and `answer` `required`, so a half-translated
 * FAQ is a 422 — the form asks for both rather than letting the server refuse.
 *
 * The answer is rich text, so it uses the shared editor rather than a textarea:
 * the storefront renders it as HTML, and the editor's short format list is what
 * keeps pasted markup out.
 *
 * ⚠️ **`is_active` is `required`**, not `sometimes`, on both create and update
 * — so it is always sent, even when unchanged.
 */
@Component({
  selector: 'app-faq-form',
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
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    RichTextInputComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './faq-form.component.html',
  styleUrl: './faq-form.component.scss',
})
export class FaqFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FaqsApiService);
  private readonly categories = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly questionMaxLength = FAQ_QUESTION_MAX_LENGTH;
  readonly sortOrderMin = FAQ_SORT_ORDER_MIN;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly selected_faq_category_id = signal<DropdownOption | null>(null);
  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly recordId = signal<number | null>(null);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'faqs.form.createTitle' : 'faqs.form.editTitle',
  );

  readonly labels = translatedComputed(() => ({
    answerEn: this.i18n.instant('faqs.form.fields.answerEn'),
    answerAr: this.i18n.instant('faqs.form.fields.answerAr'),
  }));

  readonly translatableLocales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('faqs.detail.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('faqs.detail.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'question',
      label: this.i18n.instant('faqs.columns.question'),
      required: true,
    },
  ]);

  readonly categorySource: EntitySelectSource = (query) =>
    this.categories.optionsSource({ search: query.search, per_page: query.per_page });

  readonly form = this.fb.group({
    faq_category_id: this.fb.control<number | null>(null),
    sort_order: this.fb.control<number | null>(null, Validators.min(FAQ_SORT_ORDER_MIN)),
    is_active: this.fb.control(false),
    en: this.fb.group({
      question: ['', [Validators.required, Validators.maxLength(FAQ_QUESTION_MAX_LENGTH)]],
      answer: ['', Validators.required],
    }),
    ar: this.fb.group({
      question: ['', [Validators.required, Validators.maxLength(FAQ_QUESTION_MAX_LENGTH)]],
      answer: ['', Validators.required],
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
    void this.router.navigate(['/faqs']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (faq) => {
          if (!faq) {
            this.status.set('not-found');
            return;
          }
          this.patch(faq);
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
      faq_category_id: raw.faq_category_id,
      ...(raw.sort_order === null ? {} : { sort_order: raw.sort_order }),
      // Required on both verbs, so always sent as a `0 | 1` tinyint.
      is_active: (raw.is_active ? 1 : 0) as 0 | 1,
      en: { question: raw.en.question.trim(), answer: raw.en.answer },
      ar: { question: raw.ar.question.trim(), answer: raw.ar.answer },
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
        this.toast.success(id === null ? 'faqs.created' : 'faqs.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private patch(faq: Faq): void {
    this.selected_faq_category_id.set(
      faq.faq_category?.id != null && faq.faq_category?.name
        ? { id: faq.faq_category?.id!, name: faq.faq_category?.name! }
        : null,
    );
    const en = faqTranslation(faq.translations, 'en');
    const ar = faqTranslation(faq.translations, 'ar');

    this.form.patchValue({
      faq_category_id: faq.faq_category_id,
      sort_order: faq.sort_order,
      is_active: faq.is_active === 1,
      en: { question: en.question ?? '', answer: en.answer ?? '' },
      ar: { question: ar.question ?? '', answer: ar.answer ?? '' },
    });
    this.form.markAsPristine();
  }
}
