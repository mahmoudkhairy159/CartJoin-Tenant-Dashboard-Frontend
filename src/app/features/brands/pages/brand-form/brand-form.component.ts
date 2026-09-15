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
import { Brand } from '@domain/models/brand.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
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
import { BRAND_IMAGE_ACCEPT, validateBrandImage } from '../../models/brand-image.validator';
import { BrandsApiService } from '../../services/brands-api.service';
import { BrandFormValue, toBrandCreatePayload, toBrandUpdatePayload } from './brand-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const WEBSITE_MAX_LENGTH = 255;

@Component({
  selector: 'app-brand-form',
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
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './brand-form.component.html',
  styleUrl: './brand-form.component.scss',
})
export class BrandFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(BrandsApiService);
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
    this.isCreateMode() ? 'brands.form.createTitle' : 'brands.form.editTitle',
  );

  /** Edit-mode label for the immutable owning tenant (Constraint 4). */
  readonly existingTenantLabel = signal<string | null>(null);

  /**
   * The persisted slugs, shown read-only on the edit form — server-generated
   * and never regenerated (`onUpdate => false`), so renaming does not change
   * them and the client never submits them.
   */
  readonly currentSlugs = signal<{ en: string | null; ar: string | null }>({
    en: null,
    ar: null,
  });

  readonly imageFile = signal<File | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly imageAccept = BRAND_IMAGE_ACCEPT;
  /** Template binding for the shared avatar-field validator. */
  readonly validateImage = validateBrandImage;
  readonly currentImageUrl = signal<string | null>(null);

  private initialFormSnapshot = '';

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, Validators.required),
    en: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      description: this.fb.control(''),
    }),
    website_url: this.fb.control('', [
      Validators.maxLength(WEBSITE_MAX_LENGTH),
      // Optional URL: Laravel's `url` rule requires a scheme; blank is valid.
      Validators.pattern(/^https?:\/\/.+/),
    ]),
    sort_order: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('brands.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('brands.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('brands.form.fields.name'), required: true },
    {
      controlName: 'description',
      label: this.i18n.instant('brands.form.fields.description'),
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
    return this.formSnapshot() !== this.initialFormSnapshot || this.imageFile() !== null;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      const tenantId = Number(this.route.snapshot.queryParamMap.get('tenantId'));
      this.form.reset({
        tenant_id: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        en: { name: '', description: '' },
        ar: { name: '', description: '' },
        website_url: '',
        sort_order: null,
        is_active: true,
      });
      this.existingTenantLabel.set(null);
      this.currentSlugs.set({ en: null, ar: null });
      this.clearFile();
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

    if (this.imageError()) {
      this.submitState.setFormError(this.imageError());
      return;
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as BrandFormValue;
    const image = this.imageFile();
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.api.createRecord(toBrandCreatePayload(value, image), writeOptions)
        : this.api.updateRecord(id, toBrandUpdatePayload(value, image), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.imageFile.set(null);
        this.rememberCleanForm();
        this.toast.success(id === null ? 'brands.form.created' : 'brands.form.updated');
        void this.router.navigate(['/brands']);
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
    if (!file) {
      this.imageError.set(null);
      this.imageFile.set(null);
      return;
    }
    const failure = validateBrandImage(file);
    this.imageError.set(failure);
    this.imageFile.set(failure ? null : file);
  }

  onImageValidation(message: string | null): void {
    this.imageError.set(message);
    if (message) {
      this.imageFile.set(null);
    }
  }

  controlError(path: 'website_url' | 'sort_order'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/brands']);
  }

  private rememberCleanForm(): void {
    this.form.markAsPristine();
    this.initialFormSnapshot = this.formSnapshot();
  }

  private formSnapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private patch(record: Brand): void {
    this.form.reset({
      tenant_id: record.tenant_id,
      en: {
        name: translationField(record.translations, 'en', 'name'),
        description: translationField(record.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(record.translations, 'ar', 'name'),
        description: translationField(record.translations, 'ar', 'description'),
      },
      website_url: record.website_url ?? '',
      sort_order: record.sort_order && record.sort_order > 0 ? record.sort_order : null,
      is_active: record.is_active === 1,
    });
    this.existingTenantLabel.set(`#${record.tenant_id}`);
    this.currentSlugs.set({
      en: record.translations?.['en']?.slug ?? record.slug,
      ar: record.translations?.['ar']?.slug ?? null,
    });
    this.currentImageUrl.set(record.image_url);
    this.clearFile();
    this.form.markAsPristine();
  }

  private clearFile(): void {
    this.imageFile.set(null);
    this.imageError.set(null);
  }
}
