import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { OrdersApiService } from '@features/orders/services/orders-api.service';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { CATEGORY_PERMISSIONS } from '@features/categories/categories.permissions';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { COMMISSION_MONEY_PATTERN, CommissionPreviewResult } from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { CategoriesApiService } from '../../../categories/services/categories-api.service';
import { ProductsApiService } from '../../../products/services/products-api.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import { resolutionSourceLabels } from '../commission-views';

/**
 * The three things an operator can *do* to commissions, on one page: preview a
 * rate, capture an order, and queue a vendor statement.
 *
 * **Preview and export are `commission.show`; capture is `commission.manage`.**
 * Capture shares its key with the rule editor, so a role that may only read
 * commissions can still try a what-if but cannot write any.
 *
 * ⚠️ **The export does not arrive here.** It queues `ExportVendorStatementJob`
 * and answers 202 with a message — no job id, no status route, no download —
 * so the confirmation says the file is prepared in the background. Recorded in
 * `tenant-dashboard-frontend-documentation/backend-patches/`.
 *
 * The preview result is whatever `CommissionService::preview` returns rather
 * than a resource, so the known fields are shown and the whole payload is
 * offered as JSON beneath them.
 */
@Component({
  selector: 'app-commission-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DateFieldComponent,
    EntityCardComponent,
    EntitySelectComponent,
    HasPermissionDirective,
    JsonViewerComponent,
  ],
  templateUrl: './commission-preview.component.html',
  styleUrl: './commission-preview.component.scss',
})
export class CommissionPreviewComponent {
  private readonly orderLookup = inject(OrdersApiService);
  readonly canReadOrder = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, ORDER_PERMISSIONS.show),
  );
  readonly orderSource: EntitySelectSource = ({ search }) => this.orderLookup.orderOptions(search);

  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  readonly canReadProduct = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, PRODUCT_PERMISSIONS.show),
  );
  readonly canReadCategory = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role ?? null, CATEGORY_PERMISSIONS.show),
  );
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CommissionsApiService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly categories = inject(CategoriesApiService);
  private readonly products = inject(ProductsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly previewSubmit = createAsyncFormSubmit();

  readonly permissions = COMMISSION_PERMISSIONS;

  readonly previewBusy = this.previewSubmit.busy;
  readonly previewError = this.previewSubmit.formError;

  readonly result = signal<CommissionPreviewResult | null>(null);
  readonly capturedCount = signal<number | null>(null);

  readonly sourceLabels = translatedComputed(() => resolutionSourceLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('commissions.emptyValue'));

  readonly vendorSource: EntitySelectSource = (query) =>
    this.vendors.vendorOptionsSource({ search: query.search, per_page: query.per_page });

  readonly categorySource: EntitySelectSource = (query) => this.categories.dropdownSource(query);
  readonly productSource: EntitySelectSource = (query) => this.products.dropdown(query);

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly previewForm = this.fb.group({
    vendor_id: this.fb.control<number | null>(null, Validators.required),
    amount: ['', [Validators.required, Validators.pattern(COMMISSION_MONEY_PATTERN)]],
    product_id: this.fb.control<number | null>(null, Validators.min(1)),
    category_id: this.fb.control<number | null>(null, Validators.min(1)),
    tax_amount: ['', Validators.pattern(COMMISSION_MONEY_PATTERN)],
    shipping_share: ['', Validators.pattern(COMMISSION_MONEY_PATTERN)],
    quantity: this.fb.control<number | null>(null, Validators.min(1)),
    currency_id: this.fb.control<number | null>(null),
  });

  readonly captureForm = this.fb.group({
    order_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
  });

  readonly exportForm = this.fb.group(
    {
      vendor_id: this.fb.control<number | null>(null, Validators.required),
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: ['', Validators.required],
      to: ['', Validators.required],
    },
    // The API validates `to` as `after:from`; failing it here costs a round trip.
    { validators: dateRangeValidator('from', 'to') },
  );

  /** The preview's own resolution source, which is the point of running it. */
  readonly resolutionLabel = () => {
    const source = this.result()?.resolution_source;
    if (typeof source !== 'string' || source.length === 0) {
      return this.dash();
    }
    return this.sourceLabels()[source] ?? source;
  };

  // ------------------------------------------------------------------
  // Preview — a read, so it runs without a confirmation
  // ------------------------------------------------------------------

  runPreview(): void {
    if (!this.previewSubmit.begin(this.previewForm)) {
      return;
    }

    const raw = this.previewForm.getRawValue();

    this.api
      .preview({
        vendor_id: raw.vendor_id as number,
        amount: raw.amount.trim(),
        product_id: raw.product_id,
        category_id: raw.category_id,
        tax_amount: blankToNull(raw.tax_amount),
        shipping_share: blankToNull(raw.shipping_share),
        quantity: raw.quantity,
        currency_id: raw.currency_id,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.previewSubmit.finish();
          this.result.set(result ?? null);
        },
        error: (error: ApiError) => {
          this.result.set(null);
          this.previewSubmit.fail(error, {
            form: this.previewForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  // ------------------------------------------------------------------
  // Capture — writes commission rows, so it is confirmed
  // ------------------------------------------------------------------

  confirmCapture(): void {
    this.captureForm.markAllAsTouched();
    if (this.captureForm.invalid) {
      return;
    }

    const orderId = this.captureForm.getRawValue().order_id as number;

    this.confirm.run(
      {
        title: 'commissions.capture.title',
        body: 'commissions.capture.prompt',
        bodyParams: { order: `#${orderId}` },
        confirmLabel: 'commissions.capture.confirm',
        destructive: false,
      },
      () => this.api.capture({ order_id: orderId }, formWriteOptions()),
      {
        success: 'commissions.capture.success',
        // The response says only how many rows were written, which is exactly
        // what an operator needs to know afterwards.
        onSuccess: (result) => this.capturedCount.set(result?.captured_count ?? 0),
      },
    );
  }

  // ------------------------------------------------------------------
  // Export — queued, and it does not come back here
  // ------------------------------------------------------------------

  confirmExport(): void {
    // No `createAsyncFormSubmit` here: `confirm.run` owns the request, its busy
    // state and its error toast, so all this needs to do is guard the form.
    this.exportForm.markAllAsTouched();
    if (this.exportForm.invalid) {
      return;
    }

    const raw = this.exportForm.getRawValue();

    this.confirm.run(
      {
        title: 'commissions.export.title',
        body: 'commissions.export.prompt',
        confirmLabel: 'commissions.export.confirm',
        destructive: false,
      },
      () =>
        this.api.startExport(
          {
            vendor_id: raw.vendor_id as number,
            currency_id: raw.currency_id as number,
            from: raw.from,
            to: raw.to,
          },
          formWriteOptions(),
        ),
      { success: 'commissions.export.queued' },
    );
  }

  clearResult(): void {
    this.result.set(null);
    this.previewSubmit.setFormError(null);
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
