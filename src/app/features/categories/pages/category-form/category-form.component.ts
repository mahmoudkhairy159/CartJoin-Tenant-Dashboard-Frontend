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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Category } from '@domain/models/category.model';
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
const META_TITLE_MAX_LENGTH = 255;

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

  readonly selected_parent_id = signal<DropdownOption | null>(null);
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
      meta_title: this.fb.control('', Validators.maxLength(META_TITLE_MAX_LENGTH)),
      meta_description: this.fb.control(''),
      description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      meta_title: this.fb.control('', Validators.maxLength(META_TITLE_MAX_LENGTH)),
      meta_description: this.fb.control(''),
      description: this.fb.control(''),
    }),
    sort_order: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
  });

  readonly parentSource = Object.assign(
    (query: { search?: string; page?: number; per_page: number }) =>
      this.api.dropdown({ ...query, excludeSubtreeId: this.recordId() ?? undefined }),
    { resolve: this.api.pickerSource?.resolve },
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
      this.clearFiles();
      this.rememberCleanForm();
      this.status.set('ready');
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

  private rememberCleanForm(): void {
    this.form.markAsPristine();
    this.initialFormSnapshot = this.formSnapshot();
  }

  private formSnapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private patch(record: Category): void {
    this.selected_parent_id.set(record.parent ?? null);
    this.form.reset({
      parent_id: record.parent_id,
      en: localeFromRecord(record, 'en'),
      ar: localeFromRecord(record, 'ar'),
      sort_order: record.sort_order && record.sort_order > 0 ? record.sort_order : null,
      is_active: record.is_active === 1,
    });
    this.currentImageUrl.set(record.image_url);
    this.currentIconUrl.set(record.icon_url);
    this.clearFiles();
    this.form.markAsPristine();
  }

  private clearFiles(): void {
    this.imageFile.set(null);
    this.iconFile.set(null);
    this.imageError.set(null);
    this.iconError.set(null);
  }
}

function emptyLocale() {
  return { name: '', meta_title: '', meta_description: '', description: '' };
}

function localeFromRecord(record: Category, locale: 'en' | 'ar') {
  return {
    name: translationField(record.translations, locale, 'name'),
    meta_title: translationField(record.translations, locale, 'meta_title'),
    meta_description: translationField(record.translations, locale, 'meta_description'),
    description: translationField(record.translations, locale, 'description'),
  };
}
