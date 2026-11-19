import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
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
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  FLASH_SALE_IMAGE_EXTENSIONS,
  FlashSale,
  FlashSalePayload,
} from '@domain/models/flash-sale.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { toBackendDateTime, toDateTimeInputValue } from '@shared/forms/date-time-input';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';

/**
 * Create or edit a flash sale.
 *
 * The form keeps its locale maps under each field (`name: { en, ar }`); the
 * service regroups them locale-first on the way out, as `en.name` /
 * `en[name]`, which is what the backend validates.
 *
 * ⚠️ **The image can only be set at creation.** `UpdateFlashSaleRequest`
 * validates `image`, but its route is a plain `PUT` and PHP does not parse a
 * multipart body on PUT — and there is no `POST` + `_method=PUT` route to use
 * instead. The edit form therefore shows the current image and says it cannot
 * be replaced here, rather than offering a file input that would be dropped.
 *
 * **Status is not a field.** Activating, ending and cancelling are three
 * separate routes with three separate permissions, offered from the list and
 * the detail page.
 */
@Component({
  selector: 'app-flash-sale-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    DateTimeFieldComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './flash-sale-form.component.html',
  styleUrl: './flash-sale-form.component.scss',
})
export class FlashSaleFormComponent implements CanLeaveWithUnsavedChanges {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FlashSalesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = FLASH_SALE_PERMISSIONS;
  readonly imageAccept = FLASH_SALE_IMAGE_EXTENSIONS.map((ext) => `.${ext}`).join(',');

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly saleId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly selectedImage = signal<File | null>(null);
  readonly imageDragging = signal(false);

  readonly isCreateMode = computed(() => this.saleId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'flashSales.form.createTitle' : 'flashSales.form.editTitle',
  );

  readonly form = this.fb.group(
    {
      name_en: ['', [Validators.required, Validators.maxLength(255)]],
      name_ar: ['', [Validators.required, Validators.maxLength(255)]],
      description_en: this.fb.control<string>(''),
      description_ar: this.fb.control<string>(''),
      starts_at: this.fb.control<string>(''),
      ends_at: this.fb.control<string>(''),
    },
    // `after:starts_at` server-side — strictly after, so `allowEqual` stays off.
    { validators: dateRangeValidator('starts_at', 'ends_at') },
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.saleId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.selectedImage() !== null;
  }

  pickImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedImage.set(input.files?.[0] ?? null);
    // Allow re-picking the same file after clear.
    input.value = '';
  }

  onImageDragOver(event: DragEvent): void {
    event.preventDefault();
    this.imageDragging.set(true);
  }

  onImageDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.imageDragging.set(false);
  }

  onImageDrop(event: DragEvent): void {
    event.preventDefault();
    this.imageDragging.set(false);
    this.selectedImage.set(event.dataTransfer?.files?.[0] ?? null);
  }

  clearImage(): void {
    this.selectedImage.set(null);
  }

  readableImageSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  hasDateRangeError(): boolean {
    return (
      this.form.hasError('dateRange') &&
      (this.form.controls.starts_at.touched || this.form.controls.ends_at.touched)
    );
  }

  reload(): void {
    const id = this.saleId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/flash-sales']);
  }

  submit(): void {
    if (this.isCreateMode() && this.access.reason('tenant.flash-sales.create')) return;
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.saleId();
    const image = this.selectedImage();

    const payload: FlashSalePayload = {
      name: { en: raw.name_en.trim(), ar: raw.name_ar.trim() },
      description: {
        en: blankToNull(raw.description_en),
        ar: blankToNull(raw.description_ar),
      },
      starts_at: toBackendDateTime(raw.starts_at),
      ends_at: toBackendDateTime(raw.ends_at),
      // Create only: an image on update cannot reach the server.
      ...(id === null && image ? { image } : undefined),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.selectedImage.set(null);
        this.toast.success(id === null ? 'flashSales.form.created' : 'flashSales.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        const reason = planErrorKey(error);
        if (reason) this.access.refresh();
        error = { ...error, message: reason ?? error.message };
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(
        tap((sale) => {
          if (!sale) {
            this.status.set('not-found');
            return;
          }
          this.patch(sale);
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

  private patch(sale: FlashSale): void {
    this.form.patchValue({
      name_en: translationField(sale.translations, 'en', 'name'),
      name_ar: translationField(sale.translations, 'ar', 'name'),
      description_en: translationField(sale.translations, 'en', 'description'),
      description_ar: translationField(sale.translations, 'ar', 'description'),
      starts_at: toDateTimeInputValue(sale.starts_at),
      ends_at: toDateTimeInputValue(sale.ends_at),
    });
    this.currentImageUrl.set(sale.image_url);
    this.selectedImage.set(null);
    this.form.markAsPristine();
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
