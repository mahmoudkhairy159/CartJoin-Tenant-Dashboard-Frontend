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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Category, CategoryTreeNode } from '@domain/models/category.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import {
  CATEGORY_MAX_DEPTH,
  categoryDepthUnderParent,
  categorySubtreeIds,
} from '../../category-actions';
import {
  CATEGORY_IMAGE_ACCEPT,
  validateCategoryImage,
} from '../../models/category-image.validator';
import { CategoriesApiService } from '../../services/categories-api.service';
import {
  CategoryFormValue,
  toCategoryCreatePayload,
  toCategoryUpdatePayload,
} from './category-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const SLUG_MAX_LENGTH = 255;
const META_TITLE_MAX_LENGTH = 255;

/** Kebab-case slug derivation — the backend validates nothing about format. */
export function deriveSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Component({
  selector: 'app-category-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    AvatarFieldComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './category-form.component.html',
  styleUrl: './category-form.component.scss',
})
export class CategoryFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'categories.form.createTitle' : 'categories.form.editTitle',
  );

  /** Edit-mode labels for the immutable fields (tenant, parent display). */

  /** The loaded record — the edit form's parent picker excludes its subtree. */
  private readonly record = signal<Category | null>(null);

  /** The selected tenant's category tree, for the depth pre-check. */
  private readonly tree = signal<CategoryTreeNode[] | null>(null);

  readonly imageFile = signal<File | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly iconFile = signal<File | null>(null);
  readonly iconError = signal<string | null>(null);
  readonly imageAccept = CATEGORY_IMAGE_ACCEPT;
  /** Template binding for the shared avatar-field validator. */
  readonly validateImage = validateCategoryImage;
  readonly currentImageUrl = signal<string | null>(null);
  readonly currentIconUrl = signal<string | null>(null);

  private initialFormSnapshot = '';

  readonly form = this.fb.group({
    parent_id: this.fb.control<number | null>(null),
    en: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      slug: this.fb.control('', [Validators.required, Validators.maxLength(SLUG_MAX_LENGTH)]),
      meta_title: this.fb.control('', Validators.maxLength(META_TITLE_MAX_LENGTH)),
      meta_description: this.fb.control(''),
      description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      slug: this.fb.control('', [Validators.required, Validators.maxLength(SLUG_MAX_LENGTH)]),
      meta_title: this.fb.control('', Validators.maxLength(META_TITLE_MAX_LENGTH)),
      meta_description: this.fb.control(''),
      description: this.fb.control(''),
    }),
    sort_order: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
  });

  /** Per-locale slug auto-derivation that stops once the operator edits it. */
  private readonly slugTouched = { en: false, ar: false };
  private readonly lastAutoSlug = { en: '', ar: '' };

  /**
   * The parent picker must offer only same-tenant categories and must exclude
   * the edited category plus its whole descendant subtree (deeper cycles are
   * not blocked server-side). The dropdown endpoint filters by tenant; the
   * subtree exclusion is applied on top from the tree.
   */
  readonly parentSource = (query: { search?: string; per_page: number }) =>
    this.api
      .dropdown({
        search: query.search,
        per_page: query.per_page,
      })
      .pipe(
        map((page) =>
          page
            ? {
                ...page,
                items: page.items.filter((item) => !this.excludedParentIds()?.has(item.id)),
              }
            : page,
        ),
      );

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('categories.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('categories.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('categories.form.fields.name'),
      required: true,
    },
    {
      controlName: 'slug',
      label: this.i18n.instant('categories.form.fields.slug'),
      required: true,
    },
    {
      controlName: 'meta_title',
      label: this.i18n.instant('categories.form.fields.metaTitle'),
    },
    {
      controlName: 'meta_description',
      label: this.i18n.instant('categories.form.fields.metaDescription'),
      multiline: true,
      rows: 2,
    },
    {
      controlName: 'description',
      label: this.i18n.instant('categories.form.fields.description'),
      multiline: true,
      rows: 4,
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });

    // The parent picker and the depth pre-check both read the acting store's
    // tree, which is fixed for the session, so it is loaded once rather than
    // reloaded whenever a tenant changes — there is no tenant to change.
    this.loadTree();

    for (const locale of ['en', 'ar'] as const) {
      this.form.controls[locale].controls.name.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((name) => {
          if (!this.slugTouched[locale]) {
            const nextSlug = deriveSlug(name);
            this.lastAutoSlug[locale] = nextSlug;
            this.form.controls[locale].controls.slug.setValue(nextSlug);
          }
        });

      this.form.controls[locale].controls.slug.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((slug) => {
          if (slug && slug !== this.lastAutoSlug[locale]) {
            this.slugTouched[locale] = true;
          }
        });
    }
  }

  hasUnsavedChanges(): boolean {
    return (
      this.formSnapshot() !== this.initialFormSnapshot ||
      this.imageFile() !== null ||
      this.iconFile() !== null
    );
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.form.reset({
        parent_id: null,
        en: emptyLocale(),
        ar: emptyLocale(),
        sort_order: null,
        is_active: true,
      });
      this.slugTouched.en = false;
      this.slugTouched.ar = false;
      this.lastAutoSlug.en = '';
      this.lastAutoSlug.ar = '';
      this.record.set(null);
      this.clearFiles();
      this.rememberCleanForm();
      this.status.set('ready');
      void this.loadTree();
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.patch(record);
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
    this.submitState.setFormError(null);

    const fileFailure = this.imageError() ?? this.iconError();
    if (fileFailure) {
      this.submitState.setFormError(fileFailure);
      return;
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    if (!this.verifyDepthBudget()) {
      this.submitState.finish();
      this.submitState.setFormError('categories.form.errors.depth');
      return;
    }

    const value = this.form.getRawValue() as CategoryFormValue;
    const files = { image: this.imageFile(), icon: this.iconFile() };
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.api.createRecord(toCategoryCreatePayload(value, files), writeOptions)
        : this.api.updateRecord(id, toCategoryUpdatePayload(value, files), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.clearFiles();
        this.rememberCleanForm();
        this.toast.success(id === null ? 'categories.form.created' : 'categories.form.updated');
        void this.router.navigate(['/categories']);
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  onImageFile(file: File | null): void {
    this.onFile(file, this.imageError, this.imageFile);
  }

  onIconFile(file: File | null): void {
    this.onFile(file, this.iconError, this.iconFile);
  }

  onImageValidation(message: string | null): void {
    this.imageError.set(message);
    if (message) {
      this.imageFile.set(null);
    }
  }

  onIconValidation(message: string | null): void {
    this.iconError.set(message);
    if (message) {
      this.iconFile.set(null);
    }
  }

  controlError(path: 'sort_order'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/categories']);
  }

  private onFile(
    file: File | null,
    error: typeof this.imageError,
    target: typeof this.imageFile,
  ): void {
    if (!file) {
      error.set(null);
      target.set(null);
      return;
    }
    const failure = validateCategoryImage(file);
    error.set(failure);
    target.set(failure ? null : file);
  }

  /**
   * Client-side nesting pre-check (Constraint 1): the backend enforces the
   * 5-level cap in the service and surfaces a violation as a 500 with a flat
   * `errors[]` array, not a mappable 422 — so the form blocks it first, using
   * the tree to find the target parent's depth. When the tree is unavailable
   * (lookup failed) the submit proceeds and the server's 500 lands in the
   * form-level summary as a fallback.
   */
  private verifyDepthBudget(): boolean {
    const tree = this.tree();
    const parentId = this.form.controls.parent_id.value;
    if (!tree || parentId === null) {
      return true;
    }

    const current = this.record();
    if (current && parentId === current.id) {
      return false;
    }

    const depth = categoryDepthUnderParent(tree, parentId);
    if (depth === null) {
      return true;
    }
    return depth <= CATEGORY_MAX_DEPTH;
  }

  private loadTree(): void {
    this.tree.set(null);
    this.api
      .tree()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tree) => this.tree.set(tree ?? []),
        error: () => this.tree.set(null),
      });
  }

  /** Subtree ids the parent picker must exclude (self + descendants). */
  readonly excludedParentIds = computed<ReadonlySet<number> | null>(() => {
    const tree = this.tree();
    const current = this.record();
    if (!tree || !current) {
      return null;
    }
    return categorySubtreeIds(tree, current.id);
  });

  private rememberCleanForm(): void {
    this.form.markAsPristine();
    this.initialFormSnapshot = this.formSnapshot();
  }

  private formSnapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private patch(record: Category): void {
    this.record.set(record);
    this.form.reset({
      parent_id: record.parent_id,
      en: localeFromRecord(record, 'en'),
      ar: localeFromRecord(record, 'ar'),
      sort_order: record.sort_order && record.sort_order > 0 ? record.sort_order : null,
      is_active: record.is_active === 1,
    });
    this.slugTouched.en = true;
    this.slugTouched.ar = true;
    this.currentImageUrl.set(record.image_url);
    this.currentIconUrl.set(record.icon_url);
    this.clearFiles();
    this.form.markAsPristine();
    void this.loadTree();
  }

  private clearFiles(): void {
    this.imageFile.set(null);
    this.iconFile.set(null);
    this.imageError.set(null);
    this.iconError.set(null);
  }
}

function emptyLocale() {
  return { name: '', slug: '', meta_title: '', meta_description: '', description: '' };
}

function localeFromRecord(record: Category, locale: 'en' | 'ar') {
  return {
    name: translationField(record.translations, locale, 'name'),
    slug: translationField(record.translations, locale, 'slug'),
    meta_title: translationField(record.translations, locale, 'meta_title'),
    meta_description: translationField(record.translations, locale, 'meta_description'),
    description: translationField(record.translations, locale, 'description'),
  };
}
