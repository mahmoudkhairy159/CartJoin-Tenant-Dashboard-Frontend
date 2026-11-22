import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { PricingContractsApi, VendorAgreement } from '../../services/pricing-contracts-api.service';
import { PriceListVersion } from '../../models/price-list-versions.model';

@Component({
  selector: 'app-vendor-agreement-editor',
  imports: [
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ReactiveFormsModule,
    TranslatePipe,
    VariantPickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'pricingContracts.vendorAgreements' | translate">
      @if (error(); as message) {
        <app-alert tone="danger"><bdi>{{ message | translate }}</bdi></app-alert>
      }
      @if (page(); as result) {
        @if (result.items.length) {
          <ul class="agreement-list" role="list">
            @for (row of result.items; track row.id) {
              <li>
                <bdi>#{{ row.variant_id }}</bdi>
                <span>{{ ('pricingContracts.state.' + row.state) | translate }}</span>
                <span>
                  {{ 'pricingContracts.floor' | translate }}
                  <bdi>{{ row.unit_floor }} {{ row.terms.currency_code }}</bdi>
                </span>
                <span>
                  {{ ('pricingContracts.fundingOwner.' + row.funding_owner) | translate }}
                  @if (row.funding_owner === 2) {
                    <bdi>{{ row.tenant_funding_per_unit }} {{ row.terms.currency_code }}</bdi>
                  }
                </span>
              </li>
            }
          </ul>
        } @else {
          <p class="agreement-empty">{{ 'pricingContracts.noVendorAgreements' | translate }}</p>
        }
        @if (result.pagination.current_page > 1 || result.pagination.current_page < result.pagination.last_page) {
          <div class="agreement-actions">
            @if (result.pagination.current_page > 1) {
              <app-action-button variant="secondary" [disabled]="busy()" (clicked)="load(result.pagination.current_page - 1)">
                {{ 'pricingContracts.previous' | translate }}
              </app-action-button>
            }
            @if (result.pagination.current_page < result.pagination.last_page) {
              <app-action-button variant="secondary" [disabled]="busy()" (clicked)="load(result.pagination.current_page + 1)">
                {{ 'pricingContracts.next' | translate }}
              </app-action-button>
            }
          </div>
        }
      }
      @if (editable()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="agreement-form">
          <div class="app-form-grid agreement-fields">
            <app-variant-picker
              formControlName="variant_id"
              [productLabel]="'priceLists.items.fields.product' | translate"
              [variantLabel]="'pricingContracts.variant' | translate"
            />
            <div class="tagus-form-group without-icon">
              <label for="agreement-unit-floor">{{ 'pricingContracts.floor' | translate }}</label>
              <input id="agreement-unit-floor" class="input-control" formControlName="unit_floor" inputmode="decimal" dir="ltr" />
            </div>
            <div class="tagus-form-group without-icon">
              <label for="agreement-funding-owner">{{ 'pricingContracts.funding' | translate }}</label>
              <select id="agreement-funding-owner" class="input-control" formControlName="funding_owner">
                <option [ngValue]="1">{{ 'pricingContracts.fundingOwner.1' | translate }}</option>
                <option [ngValue]="2">{{ 'pricingContracts.fundingOwner.2' | translate }}</option>
              </select>
            </div>
            @if (form.controls.funding_owner.value === 2) {
              <div class="tagus-form-group without-icon">
                <label for="agreement-contribution">{{ 'pricingContracts.contribution' | translate }}</label>
                <input id="agreement-contribution" class="input-control" formControlName="tenant_funding_per_unit" inputmode="decimal" dir="ltr" />
              </div>
            }
          </div>
          <div class="agreement-actions">
            <label class="agreement-stacking">
              <input type="checkbox" formControlName="allow_stacking" />
              {{ 'pricingContracts.stacking' | translate }}
            </label>
            <app-action-button variant="primary" type="submit" [disabled]="form.invalid || blocked()" [loading]="busy()">
              {{ 'pricingContracts.requestApproval' | translate }}
            </app-action-button>
          </div>
        </form>
      }
    </app-entity-card>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--appContentGap);
    }

    .agreement-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .agreement-list li {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: var(--appSpace2) var(--appContentGap);
      padding-block: var(--appSpace3);
      border-block-end: 1px solid var(--appBorderColor);
    }

    .agreement-empty {
      color: var(--appMutedTextColor);
    }

    .agreement-form,
    .agreement-actions {
      margin-block-start: var(--appContentGap);
    }

    .agreement-fields {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
      row-gap: var(--appContentGap);
    }

    .agreement-fields app-variant-picker {
      grid-column: 1 / -1;
    }

    .agreement-actions,
    .agreement-stacking {
      display: flex;
      align-items: center;
      gap: var(--appSpace3);
    }

    .agreement-actions {
      flex-wrap: wrap;
      justify-content: space-between;
    }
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
