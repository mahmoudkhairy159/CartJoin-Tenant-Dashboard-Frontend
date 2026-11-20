import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { CatalogKind, ContractCatalog, PricingContractsApi } from '../../services/pricing-contracts-api.service';

@Component({
  selector: 'app-pricing-contracts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './pricing-contracts.component.html',
})
export class PricingContractsComponent {
  private readonly api = inject(PricingContractsApi);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  readonly catalog = signal<ContractCatalog | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly forms = {
    companies: this.fb.group({ name: ['', Validators.required] }),
    locations: this.fb.group({ name: ['', Validators.required], company_id: this.fb.control<number | null>(null, Validators.required) }),
    channels: this.fb.group({ name: ['', Validators.required], host: ['', Validators.required] }),
    memberships: this.fb.group({
      user_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
      location_id: this.fb.control<number | null>(null, Validators.required),
    }),
    assortment: this.fb.group({
      product_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
      company_id: this.fb.control<number | null>(null),
      location_id: this.fb.control<number | null>(null),
      channel_id: this.fb.control<number | null>(null),
    }),
  };

  constructor() {
    this.load();
  }

  canManage(): boolean {
    return this.catalog()?.enabled === true
      && this.permissions.has(this.session.tenantAdmin()?.role, PRICE_LIST_PERMISSIONS.manageContracts);
  }

  save(kind: CatalogKind): void {
    const form = this.forms[kind];
    if (form.invalid || this.busy() || !this.canManage()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.save(kind, form.getRawValue()).pipe(
      finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroy),
    ).subscribe({
      next: () => { form.reset(); this.load(); },
      error: (error) => this.error.set(Object.values(error.errors as Record<string, string[]> ?? {}).flat()[0] || error.message || 'errors.generic'),
    });
  }

  remove(kind: 'memberships' | 'assortment', id: number): void {
    if (this.busy() || !this.canManage()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.remove(kind, id).pipe(
      finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroy),
    ).subscribe({
      next: () => this.load(),
      error: (error) => this.error.set(error.message || 'errors.generic'),
    });
  }

  private load(): void {
    this.api.catalog().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (catalog) => this.catalog.set(catalog ?? null),
      error: (error) => this.error.set(error.message || 'errors.generic'),
    });
  }
}
