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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import {
  CMS_PAGE_META_DESCRIPTION_MAX_LENGTH,
  CMS_PAGE_META_TITLE_MAX_LENGTH,
  CMS_PAGE_SLUG_MAX_LENGTH,
  CMS_PAGE_SLUG_PATTERN,
  CMS_PAGE_TITLE_MAX_LENGTH,
  CMS_SORT_ORDER_MIN,
  CmsPage,
  CmsPagePayload,
  CmsPageTranslation,
  CmsPageTranslationPayload,
  cmsTranslation,
} from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { RichTextInputComponent } from '@shared/components/rich-text-input/rich-text-input.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CMS_PAGE_PERMISSIONS } from '../../cms.permissions';
import { CmsPagesApiService } from '../../services/cms-api.service';
import { cmsPageStatusLabels, cmsPageStatusVariant } from '../cms-views';

/** The locales the payload carries, in the order the form asks for them. */
const LOCALES = ['en', 'ar'] as const;

/**
 * Create or edit one CMS page.
 *
 * **The status is not a field here.** Neither request accepts it: a page is
 * created as a draft and moves through the lifecycle routes, which need
 * `cms-pages.publish` rather than `.update`. In edit mode the current status is
 * shown as a read-only chip so the editor knows whether they are changing live
 * content, with the transitions themselves offered on the list.
 *
 * **Two kinds of slug.** The top-level one is the page's machine identifier —
 * kebab-case, unique per store — and is required. Each locale also has its own
 * slug, which the API derives from that locale's title when it is left empty,
 * so the form treats it as an override rather than a question.
 *
 * The content is rich text: the storefront renders it as HTML.
 */
@Component({
  selector: 'app-cms-page-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    RichTextInputComponent,
    StatusChipComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './cms-page-form.component.html',
  styleUrl: './cms-page-form.component.scss',
})
export class CmsPageFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CmsPagesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissions = CMS_PAGE_PERMISSIONS;
  readonly slugMaxLength = CMS_PAGE_SLUG_MAX_LENGTH;
  readonly titleMaxLength = CMS_PAGE_TITLE_MAX_LENGTH;
  readonly metaTitleMaxLength = CMS_PAGE_META_TITLE_MAX_LENGTH;
  readonly metaDescriptionMaxLength = CMS_PAGE_META_DESCRIPTION_MAX_LENGTH;
  readonly sortOrderMin = CMS_SORT_ORDER_MIN;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly record = signal<CmsPage | null>(null);
  private readonly recordId = signal<number | null>(null);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'cmsPages.form.createTitle' : 'cmsPages.form.editTitle',
  );

  readonly statusLabels = translatedComputed(() => cmsPageStatusLabels(this.i18n));
  readonly statusVariant = cmsPageStatusVariant;
  /** A new page is always a draft, whatever the form does. */
  readonly draftStatus = CmsPageStatus.DRAFT;

  readonly labels = translatedComputed(() => ({
    contentEn: `${this.i18n.instant('cmsPages.form.fields.content')} — ${this.i18n.instant(
      'cmsPages.form.locales.en',
    )}`,
    contentAr: `${this.i18n.instant('cmsPages.form.fields.content')} — ${this.i18n.instant(
      'cmsPages.form.locales.ar',
    )}`,
  }));

  readonly translatableLocales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('cmsPages.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('cmsPages.form.locales.ar'), dir: 'rtl' },
  ]);

  /**
   * The four short translated fields. `content` is deliberately absent: it is
   * rich text, and this control renders inputs and textareas only.
   */
  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'title',
      label: this.i18n.instant('cmsPages.form.fields.title'),
      required: true,
    },
    // Derived from the locale's title server-side when left empty.
    { controlName: 'slug', label: this.i18n.instant('cmsPages.form.fields.localeSlug') },
    { controlName: 'meta_title', label: this.i18n.instant('cmsPages.form.fields.metaTitle') },
    {
      controlName: 'meta_description',
      label: this.i18n.instant('cmsPages.form.fields.metaDescription'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly form = this.fb.group({
    slug: [
      '',
      [
        Validators.required,
        Validators.maxLength(CMS_PAGE_SLUG_MAX_LENGTH),
        Validators.pattern(CMS_PAGE_SLUG_PATTERN),
      ],
    ],
    sort_order: this.fb.control<number | null>(null, Validators.min(CMS_SORT_ORDER_MIN)),
    en: this.localeGroup(),
    ar: this.localeGroup(),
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
    void this.router.navigate(['/cms/pages']);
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
        next: (page) => {
          if (!page) {
            this.status.set('not-found');
            return;
          }
          this.record.set(page);
          this.patch(page);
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
    const payload: CmsPagePayload = {
      slug: raw.slug.trim(),
      sort_order: raw.sort_order,
      en: this.localePayload(raw.en),
      ar: this.localePayload(raw.ar),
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
        this.toast.success(id === null ? 'cmsPages.created' : 'cmsPages.updated');
        this.backToList();
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private localeGroup() {
    return this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(CMS_PAGE_TITLE_MAX_LENGTH)]],
      // Derived from the title server-side when left empty, so not required.
      slug: ['', Validators.maxLength(CMS_PAGE_SLUG_MAX_LENGTH)],
      content: [''],
      meta_title: ['', Validators.maxLength(CMS_PAGE_META_TITLE_MAX_LENGTH)],
      meta_description: ['', Validators.maxLength(CMS_PAGE_META_DESCRIPTION_MAX_LENGTH)],
    });
  }

  /**
   * An omitted locale slug lets `prepareForValidation()` derive one; an empty
   * string would fail the `required` rule it applies afterwards, so the key is
   * dropped rather than sent blank.
   */
  private localePayload(raw: {
    title: string;
    slug: string;
    content: string;
    meta_title: string;
    meta_description: string;
  }): CmsPageTranslationPayload {
    const slug = raw.slug.trim();

    return {
      title: raw.title.trim(),
      ...(slug === '' ? {} : { slug }),
      content: raw.content,
      meta_title: raw.meta_title.trim(),
      meta_description: raw.meta_description.trim(),
    };
  }

  private patch(page: CmsPage): void {
    this.form.patchValue({
      slug: page.slug ?? '',
      sort_order: page.sort_order,
    });

    for (const locale of LOCALES) {
      const translation: Partial<CmsPageTranslation> = cmsTranslation(page.translations, locale);
      this.form.controls[locale].patchValue({
        title: translation.title ?? '',
        slug: translation.slug ?? '',
        content: translation.content ?? '',
        meta_title: translation.meta_title ?? '',
        meta_description: translation.meta_description ?? '',
      });
    }

    this.form.markAsPristine();
  }
}
