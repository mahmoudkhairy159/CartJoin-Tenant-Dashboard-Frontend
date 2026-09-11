import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { numericRouteId } from '@shared/utils/route-params';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';

/** One credential entry: a free-form key and its value. */
type CredentialGroup = FormGroup<{
  key: FormControl<string>;
  value: FormControl<string>;
}>;

/**
 * Replace a carrier's stored credentials.
 *
 * **Write-only, and replaced wholesale.** `TenantShippingProviderResource`
 * never serialises `credentials`, so there is nothing to pre-fill and nothing
 * to merge against: whatever is submitted becomes the complete set. The editor
 * therefore starts empty and says so, rather than looking like it is showing
 * what is stored.
 *
 * `credentials.*` is validated `required|string`, so an entry with a key but no
 * value is a 422 — both halves of a row are required here too.
 *
 * The route is keyed by the **platform provider's** id, which is what the list
 * links with.
 */
@Component({
  selector: 'app-shipping-provider-credentials',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
  ],
  templateUrl: './shipping-provider-credentials.component.html',
  styleUrl: './shipping-provider-credentials.component.scss',
})
export class ShippingProviderCredentialsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_PROVIDER_PERMISSIONS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly providerId = signal<number | null>(null);

  readonly form = this.fb.group({
    credentials: this.fb.array<CredentialGroup>([]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.providerId.set(numericRouteId(params.get('providerId')));
    });

    this.addRow();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  get rows() {
    return this.form.controls.credentials;
  }

  addRow(): void {
    this.rows.push(
      this.fb.group({
        key: ['', Validators.required],
        value: ['', Validators.required],
      }) as CredentialGroup,
    );
    this.form.markAsDirty();
  }

  removeRow(index: number): void {
    this.rows.removeAt(index);
    this.form.markAsDirty();
  }

  backToList(): void {
    void this.router.navigate(['/shipping-providers']);
  }

  submit(): void {
    const providerId = this.providerId();
    if (providerId === null || !this.submitState.begin(this.form)) {
      return;
    }

    const credentials = Object.fromEntries(
      this.rows
        .getRawValue()
        .map((row) => [row.key.trim(), row.value] as const)
        .filter(([key]) => key.length > 0),
    );

    // `credentials` is `required|array` — an empty object is a 422, so the
    // reason is given here rather than bounced off the server.
    if (Object.keys(credentials).length === 0) {
      this.submitState.finish();
      this.submitState.setFormError('shippingProviders.credentials.errors.empty');
      return;
    }

    this.api
      .updateCredentials(providerId, { credentials }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('shippingProviders.credentials.saved');
          this.backToList();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage:
              error.statusCode === 404
                ? 'shippingProviders.credentials.errors.notConnected'
                : 'errors.generic',
          });
        },
      });
  }
}
