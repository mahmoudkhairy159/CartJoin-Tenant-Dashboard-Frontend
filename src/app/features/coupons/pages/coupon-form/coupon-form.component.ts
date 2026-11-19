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
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CouponType, CouponTypeValues } from '@domain/enums/coupon-type';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  COUPON_CODE_MAX_LENGTH,
  COUPON_CODE_PATTERN,
  CouponDetail,
  CouponPayload,
} from '@domain/models/coupon.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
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
import { CategoriesApiService } from '../../../categories/services/categories-api.service';
import { ProductsApiService } from '../../../products/services/products-api.service';
import { CouponsApiService } from '../../services/coupons-api.service';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import { couponTypeLabels } from '../coupon-views';

/** One chosen restriction, with the label its picker resolved. */
interface SelectedRestriction {
  id: number;
  label: string;
}

/** `decimal:2` — two places, carried as a string so no float touches money. */
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Create or edit a coupon.
 *
 * Three backend rules shape this form, and none of them is visible in a
 * response:
 *
 * - **Restrictions replace rather than merge.** `product_ids` and
 *   `category_ids` are `sometimes|array`, and the service rewrites the whole
 *   set from whatever arrives. They are therefore sent only once the operator
 *   has touched a picker — an untouched edit omits both keys and leaves the
 *   stored restrictions alone.
 * - **`product_ids` and `category_ids` come back on `show` only.** The index
 *   does not eager-load them, so a form patched from a list row would be
 *   working from `undefined` and would clear the restrictions on save. This
 *   form always loads the record.
 * - **Every restriction id is tenant-scoped server-side.** Pinning a coupon to
 *   another store's product is a 422, not a silent cross-tenant link, so the
 *   pickers are fed from this store's own dropdown feeds.
 *
 * `ends_at` is validated `after:starts_at`, mirrored here so the operator is
 * told before the round trip.
 */
@Component({
  selector: 'app-coupon-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    DateTimeFieldComponent,
    EntityLinkComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './coupon-form.component.html',
  styleUrl: './coupon-form.component.scss',
})
export class CouponFormComponent implements CanLeaveWithUnsavedChanges {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CouponsApiService);
  private readonly productsApi = inject(ProductsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly isBatchMode = this.route.snapshot?.data['batch'] === true;
  readonly isBatchCode = signal(false);
  private batchRequestId: string | undefined;

  readonly permissionsMap = COUPON_PERMISSIONS;
  readonly types = CouponTypeValues;
  readonly percentageType = CouponType.PERCENTAGE;
  readonly codeMaxLength = COUPON_CODE_MAX_LENGTH;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly couponId = signal<number | null>(null);
  readonly products = signal<readonly SelectedRestriction[]>([]);
  readonly categories = signal<readonly SelectedRestriction[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** Stays false until a picker is touched, so an untouched edit omits both keys. */
  private readonly restrictionsTouched = signal(false);

  readonly isCreateMode = computed(() => this.couponId() === null);
  readonly titleKey = computed(() =>
    this.isBatchMode ? 'coupons.batches.create'
      : this.isCreateMode() ? 'coupons.form.createTitle' : 'coupons.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => couponTypeLabels(this.i18n));

  readonly productSource: EntitySelectSource = this.productsApi.pickerSource;

  readonly categorySource: EntitySelectSource = this.categoriesApi.pickerSource;

  readonly productPick = new FormControl<number | null>(null);
  readonly categoryPick = new FormControl<number | null>(null);

  readonly form = this.fb.group(
    {
      batch_name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]],
      quantity: [10, [Validators.required, Validators.min(1), Validators.max(100), Validators.pattern(/^\d+$/)]],
      prefix: ['', [Validators.maxLength(20), Validators.pattern(/^[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/)]],
      en: this.fb.group({
        name: ['', [Validators.required, Validators.maxLength(255)]],
        description: this.fb.control<string>(''),
      }),
      ar: this.fb.group({
        name: ['', [Validators.required, Validators.maxLength(255)]],
        description: this.fb.control<string>(''),
      }),
      code: [
        '',
        [
          Validators.required,
          Validators.maxLength(COUPON_CODE_MAX_LENGTH),
          Validators.pattern(COUPON_CODE_PATTERN),
        ],
      ],
      type: this.fb.control<CouponType>(CouponType.PERCENTAGE, Validators.required),
      value: ['', [Validators.required, Validators.pattern(DECIMAL_PATTERN)]],
      min_order_amount: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
      max_discount_amount: this.fb.control<string>('', Validators.pattern(DECIMAL_PATTERN)),
      usage_limit_global: this.fb.control<number | null>(null, Validators.min(1)),
      usage_limit_per_user: this.fb.control<number | null>(null, Validators.min(1)),
      is_active: this.fb.control(true),
      is_stackable: this.fb.control(false),
      first_order_only: this.fb.control(false),
      starts_at: this.fb.control<string>(''),
      ends_at: this.fb.control<string>(''),
    },
    // `ends_at` is `after:starts_at` server-side — strictly after, so equal
    // timestamps are a 422 and `allowEqual` stays off.
    { validators: dateRangeValidator('starts_at', 'ends_at') },
  );

  constructor() {
    if (this.isBatchMode) {
      this.form.controls.code.disable();
    } else {
      this.form.controls.batch_name.disable();
      this.form.controls.quantity.disable();
      this.form.controls.prefix.disable();
    }
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.couponId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.restrictionsTouched();
  }

  addProduct(option: DropdownOption | null): void {
    this.addRestriction(this.products, option);
    this.productPick.setValue(null);
  }

  removeProduct(index: number): void {
    this.removeRestriction(this.products, index);
  }

  addCategory(option: DropdownOption | null): void {
    this.addRestriction(this.categories, option);
    this.categoryPick.setValue(null);
  }

  removeCategory(index: number): void {
    this.removeRestriction(this.categories, index);
  }

  /** `ends_at` not after `starts_at`, surfaced before the round trip. */
  hasDateRangeError(): boolean {
    return (
      this.form.hasError('dateRange') &&
      (this.form.controls.starts_at.touched || this.form.controls.ends_at.touched)
    );
  }

  reload(): void {
    const id = this.couponId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate([this.isBatchMode ? '/coupons/batches' : '/coupons']);
  }

  submit(): void {
    if (this.isCreateMode() && this.access.reason('tenant.coupons.create')) return;
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.couponId();
    const includeRestrictions = id === null || this.restrictionsTouched();

    const terms: CouponPayload = {
      en: { name: raw.en.name, description: blankToNull(raw.en.description) },
      ar: { name: raw.ar.name, description: blankToNull(raw.ar.description) },
      type: raw.type,
      value: raw.value,
      min_order_amount: blankToNull(raw.min_order_amount),
      max_discount_amount: blankToNull(raw.max_discount_amount),
      is_active: raw.is_active ? 1 : 0,
      is_stackable: raw.is_stackable ? 1 : 0,
      first_order_only: raw.first_order_only ? 1 : 0,
      starts_at: toBackendDateTime(raw.starts_at),
      ends_at: toBackendDateTime(raw.ends_at),
      ...(includeRestrictions
        ? {
            product_ids: this.products().map((entry) => entry.id),
            category_ids: this.categories().map((entry) => entry.id),
          }
        : {}),
    };

    const options = formWriteOptions();
    let request: Observable<unknown>;
    if (this.isBatchMode) {
      this.batchRequestId ??= crypto.randomUUID();
      request = this.api.createBatch({
        ...terms,
        batch_name: raw.batch_name.trim(),
        quantity: raw.quantity,
        prefix: blankToNull(raw.prefix),
        request_id: this.batchRequestId,
      }, options);
    } else {
      const payload: CouponPayload = this.isBatchCode() ? { is_active: terms.is_active } : {
        ...terms,
        code: raw.code.trim(),
        usage_limit_global: raw.usage_limit_global,
        usage_limit_per_user: raw.usage_limit_per_user,
      };
      request = id === null ? this.api.createRecord(payload, options) : this.api.updateRecord(id, payload, options);
    }

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.restrictionsTouched.set(false);
        this.toast.success(this.isBatchMode ? 'coupons.batches.created'
          : id === null ? 'coupons.form.created' : 'coupons.form.updated');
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
        this.submitState.fail(error, {
          form: this.form,
          // Laravel nests locale errors as `en.name`; the mapper walks the
          // path, so the nested groups receive them without extra aliasing.
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  private addRestriction(target: typeof this.products, option: DropdownOption | null): void {
    if (!option) {
      return;
    }
    if (!target().some((entry) => entry.id === option.id)) {
      target.update((current) => [...current, { id: option.id, label: option.name }]);
      this.restrictionsTouched.set(true);
    }
  }

  private removeRestriction(target: typeof this.products, index: number): void {
    target.update((current) => current.filter((_, position) => position !== index));
    this.restrictionsTouched.set(true);
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(
        tap((coupon) => {
          if (!coupon) {
            this.status.set('not-found');
            return;
          }
          this.patch(coupon);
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

  private patch(coupon: CouponDetail): void {
    this.isBatchCode.set(coupon.coupon_batch_id != null);
    this.form.patchValue({
      en: {
        name: translationField(coupon.translations, 'en', 'name'),
        description: translationField(coupon.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(coupon.translations, 'ar', 'name'),
        description: translationField(coupon.translations, 'ar', 'description'),
      },
      code: coupon.code,
      type: coupon.type ?? CouponType.PERCENTAGE,
      value: coupon.value,
      min_order_amount: coupon.min_order_amount ?? '',
      max_discount_amount: coupon.max_discount_amount ?? '',
      usage_limit_global: coupon.usage_limit_global,
      usage_limit_per_user: coupon.usage_limit_per_user,
      is_active: coupon.is_active === 1,
      is_stackable: coupon.is_stackable,
      first_order_only: coupon.first_order_only,
      starts_at: toDateTimeInputValue(coupon.starts_at),
      ends_at: toDateTimeInputValue(coupon.ends_at),
    });

    // Only ids come back — the resource plucks them — so the chips show the id
    // until the operator replaces the entry. Inventing a name here would mean
    // a second round of lookups for a label the API did not send.
    const productNames = new Map(
      coupon.restricted_products?.map((record) => [record.id, record.name]),
    );
    this.products.set(
      (coupon.product_ids ?? [...productNames.keys()]).map((id) => ({
        id,
        label: productNames.get(id) || `${this.i18n.instant('relationships.product')} #${id}`,
      })),
    );
    const categoryNames = new Map(
      coupon.restricted_categories?.map((record) => [record.id, record.name]),
    );
    this.categories.set(
      (coupon.category_ids ?? [...categoryNames.keys()]).map((id) => ({
        id,
        label: categoryNames.get(id) || `${this.i18n.instant('relationships.category')} #${id}`,
      })),
    );
    this.restrictionsTouched.set(false);
    this.form.markAsPristine();
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
