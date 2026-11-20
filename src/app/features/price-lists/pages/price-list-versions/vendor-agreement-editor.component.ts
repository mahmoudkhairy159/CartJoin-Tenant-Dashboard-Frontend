import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { PricingContractsApi, VendorAgreement } from '../../services/pricing-contracts-api.service';
import { PriceListVersion } from '../../models/price-list-versions.model';

@Component({
  selector: 'app-vendor-agreement-editor',
  imports: [ActionButtonComponent, ReactiveFormsModule, TranslatePipe, VariantPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-20 mb-20">
      <h2>{{ 'pricingContracts.vendorAgreements' | translate }}</h2>
      @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
      @for (row of page()?.items; track row.id) {
        <p><bdi>#{{ row.variant_id }}</bdi> · {{ ('pricingContracts.state.' + row.state) | translate }} ·
          {{ 'pricingContracts.floor' | translate }} <bdi>{{ row.unit_floor }} {{ row.terms.currency_code }}</bdi> ·
          {{ ('pricingContracts.fundingOwner.' + row.funding_owner) | translate }}
          @if (row.funding_owner === 2) { <bdi>{{ row.tenant_funding_per_unit }} {{ row.terms.currency_code }}</bdi> }
        </p>
      }
      @if (page()?.pagination; as pagination) {
        @if (pagination.current_page > 1) {
          <app-action-button [disabled]="busy()" (clicked)="load(pagination.current_page - 1)">{{ 'pricingContracts.previous' | translate }}</app-action-button>
        }
        @if (pagination.current_page < pagination.last_page) {
          <app-action-button [disabled]="busy()" (clicked)="load(pagination.current_page + 1)">{{ 'pricingContracts.next' | translate }}</app-action-button>
        }
      }
      @if (editable()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="row">
          <div class="col-md-4">
            <app-variant-picker formControlName="variant_id"
              [productLabel]="'priceLists.items.fields.product' | translate"
              [variantLabel]="'pricingContracts.variant' | translate" />
          </div>
          <label class="col-md-4">{{ 'pricingContracts.floor' | translate }}
            <input class="input-control" formControlName="unit_floor" inputmode="decimal" dir="ltr" />
          </label>
          <label class="col-md-4">{{ 'pricingContracts.funding' | translate }}
            <select class="input-control" formControlName="funding_owner">
              <option [ngValue]="1">{{ 'pricingContracts.fundingOwner.1' | translate }}</option>
              <option [ngValue]="2">{{ 'pricingContracts.fundingOwner.2' | translate }}</option>
            </select>
          </label>
          @if (form.controls.funding_owner.value === 2) {
            <label class="col-md-4">{{ 'pricingContracts.contribution' | translate }}
              <input class="input-control" formControlName="tenant_funding_per_unit" inputmode="decimal" dir="ltr" />
            </label>
          }
          <label class="col-md-4"><input type="checkbox" formControlName="allow_stacking" /> {{ 'pricingContracts.stacking' | translate }}</label>
          <div class="mt-3"><app-action-button variant="primary" type="submit" [disabled]="form.invalid || blocked()" [loading]="busy()">{{ 'pricingContracts.requestApproval' | translate }}</app-action-button></div>
        </form>
      }
    </section>
  `,
})
export class VendorAgreementEditorComponent {
  private readonly api = inject(PricingContractsApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroy = inject(DestroyRef);
  readonly draft = input.required<PriceListVersion>();
  readonly editable = input(false);
  readonly blocked = input(false);
  readonly page = signal<Paginated<VendorAgreement> | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = this.fb.group({
    variant_id: this.fb.control<number | null>(null, Validators.required),
    unit_floor: ['', [Validators.required, Validators.pattern(/^\d{1,8}(?:\.\d{1,2})?$/)]],
    funding_owner: [1],
    tenant_funding_per_unit: [''],
    allow_stacking: [false],
  });

  constructor() {
    effect(() => {
      const id = this.draft().price_list_id;
      untracked(() => this.load(1, id));
    });
  }

  load(page: number, id = this.draft().price_list_id): void {
    this.api.agreements(id, page).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (data) => { if (id === this.draft().price_list_id) this.page.set(data ?? null); },
      error: (error) => { if (id === this.draft().price_list_id) this.error.set(error.message || 'errors.generic'); },
    });
  }

  submit(): void {
    const data = this.form.getRawValue();
    const draft = this.draft();
    if (!this.editable() || this.blocked() || this.busy() || this.form.invalid || data.variant_id === null) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.request(draft.price_list_id, draft.revision, {
      ...data, variant_id: data.variant_id,
      tenant_funding_per_unit: data.funding_owner === 2 ? data.tenant_funding_per_unit : '0.00',
    }).pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.form.reset(); this.load(1); },
      error: (error) => this.error.set(Object.values(error.errors as Record<string, string[]> ?? {}).flat()[0] || error.message || 'errors.generic'),
    });
  }
}
