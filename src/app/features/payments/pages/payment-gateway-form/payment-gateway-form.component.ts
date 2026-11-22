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
  FormGroup,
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
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import {
  PaymentGateway,
  PaymentGatewayCreatePayload,
  PaymentGatewayUpdatePayload,
  SELECTABLE_GATEWAY_PROVIDERS,
} from '@domain/models/payment.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PAYMENT_GATEWAY_PERMISSIONS } from '../../payments.permissions';
import { PaymentsApiService } from '../../services/payments-api.service';

/** One credential entry: a free-form key and its value. */
type ConfigGroup = FormGroup<{
  key: FormControl<string>;
  value: FormControl<string>;
}>;

/**
 * Configure a payment gateway.
 *
 * Two backend rules shape this form, and both are invisible from the response:
 *
 * - **The provider is immutable after creation.** `withValidator` adds an error
 *   for the key's *presence*, so resending the current value is still a 422.
 *   On edit the field is shown read-only and never submitted.
 * - **Credentials are write-only.** `config` goes up and never comes back; the
 *   API says only `has_config`. So an empty editor means "leave the stored
 *   credentials alone", and there is a separate, explicit way to replace them.
 *   Treating empty as "clear" would wipe a working gateway on any save.
 *
 * `system_credit` is excluded from the picker: it is a payment provider but is
 * never persisted as a gateway row.
 */
@Component({
  selector: 'app-payment-gateway-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    NotFoundStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './payment-gateway-form.component.html',
  styleUrl: './payment-gateway-form.component.scss',
})
export class PaymentGatewayFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = PAYMENT_GATEWAY_PERMISSIONS;
  readonly providers = SELECTABLE_GATEWAY_PROVIDERS;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly gatewayId = signal<number | null>(null);
  readonly hasStoredConfig = signal(false);
  /** True once the operator chooses to replace the stored credentials. */
  readonly replacingConfig = signal(false);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.gatewayId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'paymentGateways.form.createTitle' : 'paymentGateways.form.editTitle',
  );

  readonly providerLabels = translatedComputed<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(
      SELECTABLE_GATEWAY_PROVIDERS.map((value) => [
        value,
        this.i18n.instant(`payments.providers.${value}`),
      ]),
    ),
  );

  readonly currentProviderLabel = signal<string | null>(null);

  readonly form = this.fb.group({
    provider: this.fb.control<PaymentGatewayProvider>(
      SELECTABLE_GATEWAY_PROVIDERS[0]!,
      Validators.required,
    ),
    label: ['', [Validators.required, Validators.maxLength(255)]],
    is_active: this.fb.control(true),
    sort_order: this.fb.control<number | null>(null),
    config: this.fb.array<ConfigGroup>([]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.gatewayId.set(id);
      if (id === null) {
        this.status.set('ready');
        // A new gateway has nothing stored, so the editor starts open.
        this.replacingConfig.set(true);
        this.addConfigRow();
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  get configRows() {
    return this.form.controls.config;
  }

  addConfigRow(): void {
    this.configRows.push(
      this.fb.group({
        key: ['', Validators.required],
        value: this.fb.control<string>(''),
      }) as ConfigGroup,
    );
    this.form.markAsDirty();
  }

  removeConfigRow(index: number): void {
    this.configRows.removeAt(index);
    this.form.markAsDirty();
  }

  /** Opens the editor, which until now was deliberately not showing anything. */
  startReplacingConfig(): void {
    this.replacingConfig.set(true);
    if (this.configRows.length === 0) {
      this.addConfigRow();
    }
    this.form.markAsDirty();
  }

  cancelReplacingConfig(): void {
    this.replacingConfig.set(false);
    this.configRows.clear();
  }

  reload(): void {
    const id = this.gatewayId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/payment-gateways']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.gatewayId();

    // Only send credentials when the operator actually entered some. An empty
    // editor on edit means "leave what is stored alone" — the values cannot be
    // read back, so sending an empty object would wipe a working gateway.
    const config = this.collectConfig(raw.config);

    const request: Observable<unknown> =
      id === null
        ? this.api.createGateway(
            {
              provider: raw.provider,
              label: raw.label,
              is_active: raw.is_active,
              sort_order: raw.sort_order,
              ...(config ? { config } : {}),
            } satisfies PaymentGatewayCreatePayload,
            formWriteOptions(),
          )
        : this.api.updateGateway(
            id,
            {
              // No `provider`: it is immutable and its presence alone is a 422.
              label: raw.label,
              is_active: raw.is_active,
              sort_order: raw.sort_order,
              ...(config ? { config } : {}),
            } satisfies PaymentGatewayUpdatePayload,
            formWriteOptions(),
          );

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'paymentGateways.form.created' : 'paymentGateways.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  /** Rows with a key, as an object. `null` when there is nothing to send. */
  private collectConfig(
    rows: readonly { key: string; value: string }[],
  ): Record<string, string> | null {
    const entries = rows
      .map((row) => [row.key.trim(), row.value] as const)
      .filter(([key]) => key.length > 0);

    return entries.length > 0 ? Object.fromEntries(entries) : null;
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showGateway(id)
      .pipe(
        tap((gateway) => {
          if (!gateway) {
            this.status.set('not-found');
            return;
          }
          this.patch(gateway);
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

  private patch(gateway: PaymentGateway): void {
    this.form.patchValue({
      provider: gateway.provider ?? SELECTABLE_GATEWAY_PROVIDERS[0]!,
      label: gateway.label,
      is_active: gateway.is_active,
      sort_order: gateway.sort_order,
    });
    // Immutable after creation, so the control is locked rather than hidden —
    // the operator still needs to see which provider this is.
    this.form.controls.provider.disable({ emitEvent: false });
    this.currentProviderLabel.set(gateway.provider_label ?? gateway.provider);
    this.hasStoredConfig.set(gateway.has_config);
    this.replacingConfig.set(false);
    this.configRows.clear();
    this.form.markAsPristine();
  }
}
