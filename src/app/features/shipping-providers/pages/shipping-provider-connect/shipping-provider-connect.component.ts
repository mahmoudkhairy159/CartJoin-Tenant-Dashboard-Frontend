import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';

/**
 * Connect a carrier this store has not used before.
 *
 * Connecting a provider that is already connected is a **422**, not a no-op, so
 * the server's message is surfaced rather than swallowed.
 */
@Component({
  selector: 'app-shipping-provider-connect',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
  ],
  templateUrl: './shipping-provider-connect.component.html',
  styleUrl: './shipping-provider-connect.component.scss',
})
export class ShippingProviderConnectComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingProvidersApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_PROVIDER_PERMISSIONS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly providerSource: EntitySelectSource = (query) => this.api.availableProviderOptions(query);

  readonly form = this.fb.group({
    provider_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    is_active: this.fb.control(true),
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/shipping-providers']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    this.api
      .enableProvider(raw.provider_id as number, { is_active: raw.is_active }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('shippingProviders.connect.success');
          this.backToList();
        },
        error: (error: ApiError) => {
          // 404 means "no such provider", which here is a field-level problem
          // with the selected provider.
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage:
              error.statusCode === 404
                ? 'shippingProviders.connect.errors.unknownProvider'
                : 'errors.generic',
          });
        },
      });
  }
}
