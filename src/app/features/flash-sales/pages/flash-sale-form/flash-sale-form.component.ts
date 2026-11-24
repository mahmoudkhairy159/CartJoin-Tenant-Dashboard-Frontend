import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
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
import { Observable, catchError, of, switchMap, tap } from 'rxjs';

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
import { isValidTimezone } from '@shared/utils/timezone.util';
import { scheduleInputValue, scheduleInstant } from './flash-sale-schedule';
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
 * **Status is not a field.** Activating, ending and cancelling are three
 * separate routes with three separate permissions, offered from the list and
 * the detail page.
 */
@Component({
  selector: 'app-flash-sale-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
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

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly saleId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly selectedImage = signal<File | null>(null);
  readonly imageDragging = signal(false);
  readonly tenantTimezone = signal('UTC');
  readonly scheduleTimezone = signal('UTC');
  private existingStartsAt: string | null = null;
  private existingEndsAt: string | null = null;
  private readonly existingSale = signal<FlashSale | null>(null);

  readonly isCreateMode = computed(() => this.saleId() === null);
  readonly writeAccessAction = (): string | null => {
    if (this.isCreateMode()) return 'tenant.flash-sales.draft';
    const sale = this.existingSale();
    if (!sale?.published_at) return null;

    const input = this.form.getRawValue();
    const startsAt = scheduleInstant(input.starts_at, this.scheduleTimezone(), this.existingStartsAt);
    const endsAt = scheduleInstant(input.ends_at, this.scheduleTimezone(), this.existingEndsAt);
    const expandsWindow = (startsAt && sale.starts_at && Date.parse(startsAt) < Date.parse(sale.starts_at))
      || (endsAt && sale.ends_at && Date.parse(endsAt) > Date.parse(sale.ends_at));
    return expandsWindow || (input.allows_stacking && !sale.allows_stacking)
      || (input.accepts_vendor_proposals && !sale.accepts_vendor_proposals)
      ? 'tenant.flash-sales.expand' : null;
  };
  readonly writeAccessReason = (): string | undefined => {
    const action = this.writeAccessAction();
    return action ? this.access.reason(action) : undefined;
  };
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
      allows_stacking: false,
      accepts_vendor_proposals: false,
    },
    { validators: (group) => {
      const start = group.get('starts_at')?.value ?? '';
      const end = group.get('ends_at')?.value ?? '';
      const startsAt = scheduleInstant(start, this.scheduleTimezone(), this.existingStartsAt);
      const endsAt = scheduleInstant(end, this.scheduleTimezone(), this.existingEndsAt);
      if ((start && !startsAt) || (end && !endsAt)) return { scheduleTime: true };
      return startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt) ? { dateRange: true } : null;
    } },
  );

  constructor() {
    this.api.scheduleOptions().pipe(
      catchError(() => of(undefined)),
      switchMap((options) => {
        const timezone = options?.timezone;
        const resolved = timezone && isValidTimezone(timezone) ? timezone : 'UTC';
        this.tenantTimezone.set(resolved);
        this.scheduleTimezone.set(resolved);
        return this.route.paramMap;
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.saleId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  toggleScheduleTimezone(): void {
    const zone = this.scheduleTimezone();
    const target = zone === 'UTC' ? this.tenantTimezone() : 'UTC';
    const controls = this.form.controls;
    const startsAt = scheduleInstant(controls.starts_at.value, zone, this.existingStartsAt);
    const endsAt = scheduleInstant(controls.ends_at.value, zone, this.existingEndsAt);
    const needsInput = (controls.starts_at.value && !startsAt) || (controls.ends_at.value && !endsAt);
    this.scheduleTimezone.set(target);
    controls.starts_at.setValue(scheduleInputValue(startsAt, target));
    controls.ends_at.setValue(scheduleInputValue(endsAt, target));
    this.submitState.setFormError(needsInput ? 'flashOperations.scheduleTimeInvalid' : null);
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
    if (this.writeAccessReason()) return;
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
      starts_at: scheduleInstant(raw.starts_at, this.scheduleTimezone(), this.existingStartsAt),
      ends_at: scheduleInstant(raw.ends_at, this.scheduleTimezone(), this.existingEndsAt),
      allows_stacking: raw.allows_stacking,
      accepts_vendor_proposals: raw.accepts_vendor_proposals,
      ...(id === null ? { publish: false } : undefined),
      ...(image ? { image } : undefined),
    };

    const request: Observable<Pick<FlashSale, 'id'> | undefined> =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.selectedImage.set(null);
        this.toast.success(id === null ? 'flashSales.form.created' : 'flashSales.form.updated');
        if (id === null && saved?.id) {
          void this.router.navigate(['/flash-sales', saved.id]);
        } else {
          this.backToList();
        }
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
    this.existingSale.set(sale);
    this.existingStartsAt = sale.starts_at;
    this.existingEndsAt = sale.ends_at;
    this.form.patchValue({
      name_en: translationField(sale.translations, 'en', 'name'),
      name_ar: translationField(sale.translations, 'ar', 'name'),
      description_en: translationField(sale.translations, 'en', 'description'),
      description_ar: translationField(sale.translations, 'ar', 'description'),
      starts_at: scheduleInputValue(sale.starts_at, this.scheduleTimezone()),
      ends_at: scheduleInputValue(sale.ends_at, this.scheduleTimezone()),
      allows_stacking: sale.allows_stacking ?? false,
      accepts_vendor_proposals: sale.accepts_vendor_proposals ?? false,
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
