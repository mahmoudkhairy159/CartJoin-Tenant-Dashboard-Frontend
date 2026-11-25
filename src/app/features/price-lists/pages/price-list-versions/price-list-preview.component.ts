import { MoneyPipe } from '@shared/pipes/money.pipe';
import {
  ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';
import { ApiError } from '@core/models/api-error.model';
import { PriceList } from '@domain/models/price-list.model';
import { scheduleInputValue, scheduleInstant } from '@features/flash-sales/pages/flash-sale-form/flash-sale-schedule';
import { ReferenceApiService } from '@features/reference/services/reference-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { PriceListPreview } from '../../models/price-list-versions.model';
import { PriceListVersionsApiService } from '../../services/price-list-versions-api.service';

const REASONS = new Set([
  'applied', 'audience_mismatch', 'currency_mismatch', 'disabled', 'scheduled', 'expired',
  'no_variant_price', 'minimum_quantity', 'other_list_wins', 'better_flash_price', 'review_required',
  'draft', 'no_live_version',
  'assignment_mismatch', 'assortment_unavailable', 'vendor_approval_required',
]);

@Component({
  selector: 'app-price-list-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    ReactiveFormsModule, TranslatePipe, ActionButtonComponent, AlertComponent, EntityCardComponent,
    EntitySelectComponent, VariantPickerComponent,
  ],
  templateUrl: './price-list-preview.component.html',
})
export class PriceListPreviewComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PriceListVersionsApiService);
  private readonly reference = inject(ReferenceApiService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly customerSource = inject(UsersApiService).pickerSource;
  readonly list = input.required<PriceList>();
  readonly versionSource: EntitySelectSource = (query) => this.api.versionOptions(this.list().id, query);
  readonly timezone = input.required<string>();
  readonly channels = input<readonly { id: number; name: string }[]>([]);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<PriceListPreview | null>(null);
  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.reference.currencyOptions({ search: query.search, per_page: query.per_page }) as never;
  readonly form = this.fb.group({
    customer_id: this.fb.control<number | null>(null, Validators.required),
    variant_id: this.fb.control<number | null>(null, Validators.required),
    currency_id: this.fb.control<number | null>(null, Validators.required),
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(1000), Validators.pattern(/^\d+$/)]],
    version_id: this.fb.control<number | null>(null),
    channel_id: this.fb.control<number | null>(null),
    evaluated_at: [''],
  });

  constructor() {
    effect(() => {
      const list = this.list();
      untracked(() => {
        if (this.form.controls.currency_id.value === null) {
          this.form.controls.currency_id.setValue(list.currency_id);
        }
      });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.request?.unsubscribe();
      this.result.set(null);
      this.error.set(null);
    });
  }

  submit(): void {
    const raw = this.form.getRawValue();
    if (
      this.busy() || this.form.invalid || raw.customer_id === null || raw.variant_id === null ||
      raw.currency_id === null
    ) {
      this.form.markAllAsTouched();
      this.error.set('validation.summary');
      return;
    }
    const evaluatedAt = raw.evaluated_at
      ? scheduleInstant(raw.evaluated_at, this.timezone())
      : null;
    if (raw.evaluated_at && !evaluatedAt) {
      this.error.set('priceLists.versions.invalidTime');
      return;
    }
    this.error.set(null);
    this.result.set(null);
    this.busy.set(true);
    this.request = this.api.preview(this.list().id, {
      customer_id: raw.customer_id,
      variant_id: raw.variant_id,
      currency_id: raw.currency_id,
      quantity: raw.quantity,
      ...(raw.version_id === null ? {} : { version_id: raw.version_id }),
      ...(raw.channel_id === null ? {} : { channel_id: raw.channel_id }),
      ...(evaluatedAt ? { evaluated_at: evaluatedAt } : {}),
    })
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.result.set(result ?? null);
          if (!result) this.error.set('errors.generic');
        },
        error: (error: ApiError) => this.error.set(
          Object.values(error.errors ?? {}).find((messages) => messages.length)?.[0] ||
            error.message || 'errors.generic',
        ),
      });
  }

  reasonKey(reason: string): string {
    if (['assignment_mismatch', 'assortment_unavailable', 'vendor_approval_required'].includes(reason)) {
      return `pricingContracts.preview.${reason}`;
    }
    return `priceLists.versions.preview.reasons.${REASONS.has(reason) ? reason : 'unknown'}`;
  }

  evaluationLabel(instant: string): string {
    return scheduleInputValue(instant, this.timezone()).replace('T', ' ');
  }
}
