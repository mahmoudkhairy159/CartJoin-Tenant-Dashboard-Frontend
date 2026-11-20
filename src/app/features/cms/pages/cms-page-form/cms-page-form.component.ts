import { CmsLivePreviewComponent } from '../../components/cms-live-preview/cms-live-preview.component';
import { CmsPreviewBlock, CmsPreviewDraft } from '../../components/cms-live-preview/cms-live-preview.model';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
 * The content is rich text: the storefront renders it as HTML.
 */
@Component({
  selector: 'app-cms-page-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsLivePreviewComponent,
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
  styleUrls: ['./cms-page-form.component.scss', '../_cms-live-workspace.scss'],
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
  readonly titleMaxLength = CMS_PAGE_TITLE_MAX_LENGTH;
  readonly metaTitleMaxLength = CMS_PAGE_META_TITLE_MAX_LENGTH;
  readonly metaDescriptionMaxLength = CMS_PAGE_META_DESCRIPTION_MAX_LENGTH;
  readonly sortOrderMin = CMS_SORT_ORDER_MIN;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly record = signal<CmsPage | null>(null);
  readonly recordId = signal<number | null>(null);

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
    { controlName: 'slug', label: this.i18n.instant('cmsEditorial.slug') },
    { controlName: 'meta_title', label: this.i18n.instant('cmsPages.form.fields.metaTitle') },
    {
      controlName: 'meta_description',
      label: this.i18n.instant('cmsPages.form.fields.metaDescription'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly form = this.fb.group({
    slug: ['', [Validators.maxLength(255), Validators.pattern(/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u)]],
    sort_order: this.fb.control<number | null>(null, Validators.min(CMS_SORT_ORDER_MIN)),
    en: this.localeGroup(),
    ar: this.localeGroup(),
  });

  private readonly liveForm = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly previewApi = inject(ApiClient);
  private readonly previewBlocks = signal<{ en: CmsPreviewBlock[]; ar: CmsPreviewBlock[] }>({ en: [], ar: [] });

  readonly liveDraft = computed<CmsPreviewDraft>(() => {
    const form = this.liveForm();
    return {
      en: { title: form.en.title, html: form.en.content, blocks: this.previewBlocks().en },
      ar: { title: form.ar.title || form.en.title, html: form.ar.content || form.en.content, blocks: this.previewBlocks().ar },
    };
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
          this.loadPreviewBlocks(page);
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
      ...(raw.slug.trim() ? { slug: raw.slug.trim() } : {}),
      ...(this.record() ? { revision: this.record()?.revision ?? 0 } : {}),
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
      next: (saved) => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success('cmsLive.draftSaved');
        const savedId = saved?.id ?? id;
        if (savedId !== null) {
          void this.router.navigate(['/cms/pages', savedId]);
        } else {
          this.backToList();
        }
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private loadPreviewBlocks(page: CmsPage): void {
    this.previewBlocks.set({ en: [], ar: [] });
    if (!page.block_placements?.length) return;
    const load = (locale: 'en' | 'ar') => this.previewApi
      .get<{ blocks?: CmsPreviewBlock[] }>('cms/pages/' + page.id + '/preview', { params: { locale } })
      .pipe(map((result) => result?.blocks ?? []), catchError(() => of([])));
    forkJoin({ en: load('en'), ar: load('ar') }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((result) => {
      if (this.recordId() === page.id) this.previewBlocks.set(result);
    });
  }

  private localeGroup() {
    return this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(CMS_PAGE_TITLE_MAX_LENGTH)]],
      slug: ['', [Validators.maxLength(255), Validators.pattern(/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u)]],
      content: ['', Validators.maxLength(150000)],
      meta_title: ['', Validators.maxLength(CMS_PAGE_META_TITLE_MAX_LENGTH)],
      meta_description: ['', Validators.maxLength(CMS_PAGE_META_DESCRIPTION_MAX_LENGTH)],
    });
  }

  private localePayload(raw: {
    title: string;
    slug: string;
    content: string;
    meta_title: string;
    meta_description: string;
  }): CmsPageTranslationPayload {
    return {
      title: raw.title.trim(),
      ...(raw.slug.trim() ? { slug: raw.slug.trim() } : {}),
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
