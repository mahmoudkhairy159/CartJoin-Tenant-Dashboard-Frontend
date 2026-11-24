import { ImageUploadComponent } from '@shared/components/image-upload/image-upload.component';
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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { Product } from '@domain/models/product.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityMultiPickerComponent } from '@shared/components/entity-multi-picker/entity-multi-picker.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { ProductsApiService } from '../../services/products-api.service';
import {
  ProductFormValue,
  toProductCreatePayload,
  toProductUpdatePayload,
} from './product-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const IDENTIFIER_MAX_LENGTH = 255;

@Component({
  selector: 'app-product-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    ImageUploadComponent,
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    EntityMultiPickerComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './product-form.component.html',
  styleUrl: './product-form.component.scss',
})
export class ProductFormComponent implements CanLeaveWithUnsavedChanges {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  readonly categoryLabels = signal<Readonly<Record<number, string>>>({});
  readonly primaryCategoryId = signal<number | null>(null);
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
    this.isCreateMode() ? 'products.form.createTitle' : 'products.form.editTitle',
  );

  private initialFormSnapshot = '';

  /** Cover image preview (object URL) + raw file, mirrored like the vendor form. */
  readonly selectedImagePreview = signal<string | null>(null);
  private selectedImageFile: File | null = null;
  readonly currentImageUrl = signal<string | null>(null);
  readonly coverRemoved = signal(false);
  readonly coverPreviews = computed(() => {
    const url =
      this.selectedImagePreview() ?? (this.coverRemoved() ? null : this.currentImageUrl());
    return url ? [{ url }] : [];
  });

  /** Gallery additions queued for this save: `file -> preview URL`. */
  readonly galleryPreviews = signal<{ file: File; url: string }[]>([]);

  /** House upload limits — mirrored from the backend's `images.*` rules. */
  protected readonly maxImages = 10;
  private readonly maxImageBytes = 5_000 * 1024; // `max:5000` = 5 MB (kilobytes)
  private readonly acceptedMimes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];

  galleryFull = computed(() => this.galleryPreviews().length >= this.maxImages);

  /** Categories belong to the acting store, so the feed needs no owner. */
  readonly categorySource = this.categoriesApi.pickerSource;

  readonly form = this.fb.group({
    en: this.fb.group({
      // Nullable in the request, NOT NULL in the DB — required client-side
      // (Constraint 1: a blank name is a 500, not a 422).
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      description: this.fb.control(''),
      meta_title: this.fb.control('', Validators.maxLength(255)),
      meta_description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      description: this.fb.control(''),
      meta_title: this.fb.control('', Validators.maxLength(255)),
      meta_description: this.fb.control(''),
    }),
    sku: this.fb.control('', Validators.maxLength(IDENTIFIER_MAX_LENGTH)),
    type: this.fb.control<ProductType | null>(ProductType.SIMPLE),
    status: this.fb.control<ProductStatus | null>(ProductStatus.DRAFT),
    weight_unit: this.fb.control<WeightUnit | null>(WeightUnit.KG),
    categories: this.fb.control<readonly number[]>([]),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('products.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('products.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('products.form.fields.name'), required: true },
    {
      controlName: 'description',
      label: this.i18n.instant('products.form.fields.description'),
      multiline: true,
      rows: 5,
    },
    { controlName: 'meta_title', label: this.i18n.instant('products.form.fields.seoTitle') },
    {
      controlName: 'meta_description',
      label: this.i18n.instant('products.form.fields.seoDescription'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly typeOptions = translatedComputed(() => [
    { value: ProductType.SIMPLE, label: this.i18n.instant('products.type.simple') },
    { value: ProductType.VARIABLE, label: this.i18n.instant('products.type.variable') },
  ]);

  readonly statusOptions = translatedComputed(() => [
    { value: ProductStatus.DRAFT, label: this.i18n.instant('products.status.draft') },
    { value: ProductStatus.ACTIVE, label: this.i18n.instant('products.status.active') },
    { value: ProductStatus.INACTIVE, label: this.i18n.instant('products.status.inactive') },
    { value: ProductStatus.ARCHIVED, label: this.i18n.instant('products.status.archived') },
    { value: ProductStatus.UNDER_REVIEW, label: this.i18n.instant('products.status.underReview') },
  ]);

  readonly weightUnitOptions = translatedComputed(() => [
    { value: WeightUnit.G, label: this.i18n.instant('products.weightUnit.g') },
    { value: WeightUnit.KG, label: this.i18n.instant('products.weightUnit.kg') },
    { value: WeightUnit.LB, label: this.i18n.instant('products.weightUnit.lb') },
  ]);

  constructor() {
    this.form.controls.status.disable({ emitEvent: false });
    this.destroyRef.onDestroy(() => {
      this.clearCoverPreview();
      this.galleryPreviews().forEach(({ url }) => URL.revokeObjectURL(url));
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return (
      this.formSnapshot() !== this.initialFormSnapshot ||
      this.hasPendingFiles() ||
      this.coverRemoved()
    );
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.form.reset({
        en: { name: '', description: '' },
        ar: { name: '', description: '' },
        sku: '',
        type: ProductType.SIMPLE,
        status: ProductStatus.DRAFT,
        weight_unit: WeightUnit.KG,
        categories: [],
      });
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

  onCoverFiles(files: readonly File[]): void {
    const file = files[0];
    if (!file) {
      return;
    }
    if (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes) {
      this.toast.error('products.form.errors.imageInvalid');
      return;
    }
    this.clearCoverPreview();
    this.selectedImageFile = file;
    this.coverRemoved.set(false);
    this.selectedImagePreview.set(URL.createObjectURL(file));
  }

  clearSelectedImage(): void {
    this.clearCoverPreview();
    this.selectedImageFile = null;
    this.coverRemoved.set(!!this.currentImageUrl());
  }

  onGalleryFiles(files: readonly File[]): void {
    for (const file of files) {
      if (this.galleryPreviews().length >= this.maxImages) {
        this.toast.error('products.form.errors.tooManyImages');
        break;
      }
      if (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes) {
        this.toast.error('products.form.errors.imageInvalid');
        continue;
      }
      this.galleryPreviews.update((entries) => [
        ...entries,
        { file, url: URL.createObjectURL(file) },
      ]);
    }
  }

  removeGalleryImage(index: number): void {
    this.galleryPreviews.update((entries) => {
      const [removed] = entries.splice(index, 1);
      if (removed) {
        URL.revokeObjectURL(removed.url);
      }
      return [...entries];
    });
  }

  private hasPendingFiles(): boolean {
    return this.selectedImageFile !== null || this.galleryPreviews().length > 0;
  }

  private clearCoverPreview(): void {
    if (this.selectedImagePreview()) {
      URL.revokeObjectURL(this.selectedImagePreview() as string);
      this.selectedImagePreview.set(null);
    }
  }

  submit(): void {
    this.submitState.setFormError(null);
    if (this.isCreateMode() && this.access.reason('tenant.catalog.create')) return;

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as ProductFormValue;
    const files = {
      image: this.selectedImageFile ?? (this.coverRemoved() ? null : undefined),
      images: this.galleryPreviews().map((e) => e.file),
    };
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.api.createRecord(toProductCreatePayload(value, files), writeOptions)
        : this.api.updateRecord(id, toProductUpdatePayload(value, files), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.access.refresh();
        this.submitState.finish();
        this.galleryPreviews().forEach(({ url }) => URL.revokeObjectURL(url));
        this.galleryPreviews.set([]);
        this.clearSelectedImage();
        this.coverRemoved.set(false);
        this.rememberCleanForm();
        this.toast.success(id === null ? 'products.form.created' : 'products.form.updated');
        void this.router.navigate(['/products']);
      },
      error: (error: ApiError) => {
        const reason = planErrorKey(error);
        if (reason) {
          this.submitState.finish();
          this.submitState.setFormError(reason);
          return;
        }
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        const result = this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });

        // Duplicate SKU / blank name surface as 500 with a flat errors[]
        // (Constraints 1 & 4) — offer the save hint instead of a crash toast.
        if (result.statusCode >= 500) {
          this.submitState.setFormError('products.form.errors.saveHint');
        }
      },
    });
  }

  controlError(path: 'sku'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/products']);
  }

  private rememberCleanForm(): void {
    this.form.markAsPristine();
    this.initialFormSnapshot = this.formSnapshot();
  }

  private formSnapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  /** Binds from `translations`, never the active-locale projections. */
  private patch(record: Product): void {
    this.clearCoverPreview();
    this.selectedImageFile = null;
    this.currentImageUrl.set(record.image_url ?? null);
    this.coverRemoved.set(false);
    this.form.reset({
      en: {
        name: translationField(record.translations, 'en', 'name'),
        description: translationField(record.translations, 'en', 'description'),
        meta_title: translationField(record.translations, 'en', 'meta_title'),
        meta_description: translationField(record.translations, 'en', 'meta_description'),
      },
      ar: {
        name: translationField(record.translations, 'ar', 'name'),
        description: translationField(record.translations, 'ar', 'description'),
        meta_title: translationField(record.translations, 'ar', 'meta_title'),
        meta_description: translationField(record.translations, 'ar', 'meta_description'),
      },
      sku: record.sku ?? '',
      type: record.type,
      status: record.status,
      weight_unit: record.weight_unit ?? null,
      categories: (record.categories ?? []).map((category) => category.id),
    });
    this.categoryLabels.set(
      Object.fromEntries(
        (record.categories ?? []).map((category) => [
          category.id,
          category.name ?? `#${category.id}`,
        ]),
      ),
    );
    this.primaryCategoryId.set(
      record.categories?.find((category) => category.primary || category.pivot?.is_primary)?.id ??
        null,
    );
    this.rememberCleanForm();
  }
}
