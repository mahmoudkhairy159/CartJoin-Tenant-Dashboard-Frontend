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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { BannerPlacement } from '@domain/enums/banner-placement';
import {
  BANNER_DESTINATION_TYPES,
  Banner,
  BannerDestinationType,
} from '@domain/models/banner.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { BannersApiService } from '../../services/banners-api.service';
import { validateBannerImage } from '../../models/banner-image.validator';
import {
  BannerDestinationFields,
  BannerScheduleFields,
  toBannerCreatePayload,
  toBannerUpdatePayload,
  toDateTimeInputValue,
} from './banner-form-payload';
import { bannerPlacementOptions } from '../banner-list-view';
import { AlertComponent } from '@shared/components/alert/alert.component';

const COPY_MAX_LENGTH = 255;
const URL_MAX_LENGTH = 255;

function bannerLinkValidator(control: { value: string }): { pattern: true } | null {
  const url = control.value.trim();
  if (!url) {
    return null;
  }

  const hasControlCharacters = Array.from(url).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (/[\s\\]/.test(url) || hasControlCharacters) {
    return { pattern: true };
  }
  if (/^\/(?!\/)/.test(url)) {
    return null;
  }
  if (!/^https?:\/\/[^/?#]/i.test(url) || !URL.canParse(url)) {
    return { pattern: true };
  }

  const destination = new URL(url);
  return destination.username || destination.password ? { pattern: true } : null;
}

@Component({
  selector: 'app-banner-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateTimeFieldComponent,
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    EntitySelectComponent,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    AvatarFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './banner-form.component.html',
  styleUrl: './banner-form.component.scss',
})
export class BannerFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(BannersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();
  private initialSchedule?: BannerScheduleFields;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'banners.form.createTitle' : 'banners.form.editTitle',
  );

  readonly imageFile = signal<File | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly mobileImageFile = signal<File | null>(null);
  readonly mobileImageError = signal<string | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly currentMobileImageUrl = signal<string | null>(null);
  readonly validateImage = validateBannerImage;
  private initialDestination?: BannerDestinationFields;
  readonly destinationUnavailable = signal(false);
  private readonly initialPlacement = signal<BannerPlacement | null>(null);

  readonly form = this.fb.group(
    {
      en: this.fb.group({
        title: this.fb.control('', [Validators.required, Validators.maxLength(COPY_MAX_LENGTH)]),
        subtitle: this.fb.control('', Validators.maxLength(COPY_MAX_LENGTH)),
        description: this.fb.control('', Validators.maxLength(COPY_MAX_LENGTH)),
      }),
      ar: this.fb.group({
        title: this.fb.control('', [Validators.required, Validators.maxLength(COPY_MAX_LENGTH)]),
        subtitle: this.fb.control('', Validators.maxLength(COPY_MAX_LENGTH)),
        description: this.fb.control('', Validators.maxLength(COPY_MAX_LENGTH)),
      }),
      link_url: this.fb.control('', [Validators.maxLength(URL_MAX_LENGTH), bannerLinkValidator]),
      destination_type: this.fb.control<BannerDestinationType | null>(null),
      destination_id: this.fb.control<number | null>(null),
      link_target: this.fb.control<'_self' | '_blank'>('_blank'),
      placement: this.fb.control<BannerPlacement>(
        BannerPlacement.HOMEPAGE_HERO,
        Validators.required,
      ),
      sort_order: this.fb.control<number | null>(null, [
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      is_active: this.fb.control(true),
      starts_at: this.fb.control(''),
      ends_at: this.fb.control(''),
    },
    { validators: dateRangeValidator('starts_at', 'ends_at', { allowEqual: true }) },
  );

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('banners.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('banners.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'title', label: this.i18n.instant('banners.form.fields.title'), required: true },
    { controlName: 'subtitle', label: this.i18n.instant('banners.form.fields.subtitle') },
    {
      controlName: 'description',
      label: this.i18n.instant('banners.form.fields.description'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly placementOptions = translatedComputed(() =>
    bannerPlacementOptions(this.i18n).filter(
      ({ value }) =>
        value === BannerPlacement.HOMEPAGE_HERO ||
        value === BannerPlacement.HOMEPAGE_PROMO ||
        value === BannerPlacement.PRODUCT_PAGE_SIDE ||
        value === this.initialPlacement(),
    ),
  );
  readonly destinationTypes = BANNER_DESTINATION_TYPES;
  private readonly destinationType = toSignal(this.form.controls.destination_type.valueChanges, {
    initialValue: this.form.controls.destination_type.value,
  });
  readonly destinationSource = computed(() => {
    const type = this.destinationType();
    if (!type) return undefined;
    const source = this.api.destinationSource(type);
    const resolve = source.resolve;
    if (resolve) {
      source.resolve = (id) =>
        resolve(id).pipe(
          catchError((error: ApiError) => {
            if (
              error.statusCode === 404 &&
              this.destinationType() === type &&
              this.form.controls.destination_id.value === id
            ) {
              this.destinationUnavailable.set(true);
            }
            return of(undefined);
          }),
        );
    }
    return source;
  });

  changeDestination(): void {
    this.destinationUnavailable.set(false);
    this.form.controls.destination_id.reset(null);
    this.form.controls.link_url.reset('');
    this.configureDestination();
  }

  private configureDestination(): void {
    const control = this.form.controls.destination_id;
    control.setValidators(this.form.controls.destination_type.value ? [Validators.required] : []);
    control.updateValueAndValidity();
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.imageFile() !== null || this.mobileImageFile() !== null;
  }

  reload(): void {
    const id = this.recordId();
    this.initialSchedule = undefined;
    this.initialDestination = undefined;
    this.destinationUnavailable.set(false);
    if (id === null) {
      this.initialPlacement.set(null);
      this.form.reset({
        en: { title: '', subtitle: '', description: '' },
        ar: { title: '', subtitle: '', description: '' },
        link_url: '',
        destination_type: null,
        destination_id: null,
        link_target: '_blank',
        placement: BannerPlacement.HOMEPAGE_HERO,
        sort_order: null,
        is_active: true,
        starts_at: '',
        ends_at: '',
      });
      this.configureDestination();
      this.clearFiles();
      this.form.markAsPristine();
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

    const fileFailure = this.imageError() ?? this.mobileImageError();
    if (fileFailure) {
      this.submitState.setFormError(fileFailure);
      return;
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue();
    const files = { image: this.imageFile(), mobile_image: this.mobileImageFile() };
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.api.createRecord(toBannerCreatePayload(value, files), writeOptions)
        : this.api.updateRecord(
            id,
            toBannerUpdatePayload(value, files, this.initialSchedule, this.initialDestination),
            writeOptions,
          );

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.imageFile.set(null);
        this.mobileImageFile.set(null);
        this.form.markAsPristine();
        this.toast.success('banners.form.draftSaved');
        void this.router.navigate(['/banners']);
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.imageError.set(error.errors?.['image']?.[0] ?? null);
        this.mobileImageError.set(error.errors?.['mobile_image']?.[0] ?? null);
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  onImageFile(file: File | null): void {
    this.onFile(file, this.imageError, this.imageFile);
  }

  onMobileImageFile(file: File | null): void {
    this.onFile(file, this.mobileImageError, this.mobileImageFile);
  }

  onImageValidation(message: string | null): void {
    this.imageError.set(message);
    if (message) {
      this.imageFile.set(null);
    }
  }

  onMobileImageValidation(message: string | null): void {
    this.mobileImageError.set(message);
    if (message) {
      this.mobileImageFile.set(null);
    }
  }

  controlError(path: string): string | null {
    const control = this.form.get(path);
    return control
      ? fieldError(control, {
          pattern:
            path === 'link_url' ? 'banners.form.errors.linkUrl' : 'banners.form.errors.wholeNumber',
        })
      : null;
  }

  periodError(): string | null {
    const endsAtError = this.controlError('ends_at');
    if (endsAtError) {
      return endsAtError;
    }

    const scheduleTouched =
      this.form.controls.starts_at.touched || this.form.controls.ends_at.touched;
    return this.form.hasError('dateRange') && scheduleTouched ? 'banners.form.errors.period' : null;
  }

  backToList(): void {
    void this.router.navigate(['/banners']);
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
    const failure = validateBannerImage(file);
    error.set(failure);
    target.set(failure ? null : file);
  }

  private patch(record: Banner): void {
    this.initialPlacement.set(record.placement);
    this.initialDestination = {
      destination_type: record.destination_type ?? null,
      destination_id: record.destination_id ?? null,
    };
    const schedule = {
      starts_at: toDateTimeInputValue(record.starts_at),
      ends_at: toDateTimeInputValue(record.ends_at),
    };
    this.initialSchedule = schedule;
    this.form.reset({
      en: {
        title: translationField(record.translations, 'en', 'title'),
        subtitle: translationField(record.translations, 'en', 'subtitle'),
        description: translationField(record.translations, 'en', 'description'),
      },
      ar: {
        title: translationField(record.translations, 'ar', 'title'),
        subtitle: translationField(record.translations, 'ar', 'subtitle'),
        description: translationField(record.translations, 'ar', 'description'),
      },
      link_url: record.destination_type ? '' : (record.link_url ?? ''),
      ...this.initialDestination,
      link_target: (record.link_target ?? '_blank') as '_self' | '_blank',
      placement: record.placement,
      sort_order: record.sort_order && record.sort_order > 0 ? record.sort_order : null,
      is_active: record.is_active === 1,
      ...schedule,
    });
    this.configureDestination();
    this.currentImageUrl.set(record.image_url);
    this.currentMobileImageUrl.set(record.mobile_image_url);
    this.clearFiles();
    this.form.markAsPristine();
  }

  private clearFiles(): void {
    this.imageFile.set(null);
    this.mobileImageFile.set(null);
    this.imageError.set(null);
    this.mobileImageError.set(null);
  }
}
