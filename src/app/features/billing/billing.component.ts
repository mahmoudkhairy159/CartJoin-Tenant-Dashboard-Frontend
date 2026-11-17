import { Component, ChangeDetectionStrategy, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { forkJoin, Observable } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { BillingApiService } from './billing-api.service';
import {
  BillingOverview,
  BillingPlan,
  BillingQuote,
  BillingInvoice,
  SetupReadiness,
} from './billing.models';

@Component({
  selector: 'app-billing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
  ],
  templateUrl: './billing.component.html',
  styleUrl: './billing.component.scss',
})
export class BillingComponent {
  private readonly api = inject(BillingApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly saved = signal(false);
  readonly overview = signal<BillingOverview | null>(null);
  readonly plans = signal<BillingPlan[]>([]);
  readonly invoices = signal<BillingInvoice[]>([]);
  readonly readiness = signal<SetupReadiness | null>(null);
  readonly quote = signal<BillingQuote | null>(null);
  readonly invoicePage = signal(1);
  readonly lastPage = signal(1);
  readonly resources = ['products', 'vendors', 'staff'] as const;
  selectedPlan: number | null = null;
  private confirmKey = '';
  constructor() {
    this.load();
  }
  load(): void {
    this.loading.set(true);
    this.error.set(false);
    forkJoin({
      overview: this.api.overview(),
      plans: this.api.plans(),
      invoices: this.api.invoices(this.invoicePage()),
      readiness: this.api.readiness(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.overview.set(r.overview ?? null);
          this.plans.set((r.plans ?? []).filter((p) => p.is_active && p.is_published));
          this.invoices.set(r.invoices?.items ?? []);
          this.lastPage.set(r.invoices?.pagination.last_page ?? 1);
          this.readiness.set(r.readiness ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  planName(plan: BillingPlan): string {
    return plan.translations[this.i18n.language()]?.name ?? plan.name;
  }
  steps() {
    return Object.entries(this.readiness()?.steps ?? {}).map(([key, complete]) => ({
      key,
      complete,
    }));
  }
  limit(resource: 'products' | 'vendors' | 'staff'): number | null {
    return this.overview()?.subscription?.plan[`max_${resource}`] ?? null;
  }
  getQuote(): void {
    if (!this.selectedPlan) return;
    this.busy.set(true);
    this.error.set(false);
    this.saved.set(false);
    this.api
      .quote(this.selectedPlan)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          this.quote.set(q ?? null);
          this.confirmKey = crypto.randomUUID();
          this.busy.set(false);
        },
        error: () => {
          this.error.set(true);
          this.busy.set(false);
        },
      });
  }
  enroll(): void {
    if (this.selectedPlan) this.write(this.api.enroll(this.selectedPlan));
  }
  confirmQuote(): void {
    const quote = this.quote();
    if (quote) this.write(this.api.confirm(quote.quote_id, this.confirmKey));
  }
  testPay(invoice: BillingInvoice, succeeded: boolean): void {
    this.write(this.api.testPayment(invoice.id, succeeded, crypto.randomUUID()));
  }
  cancelChange(): void {
    this.write(this.api.cancelChange());
  }
  cancel(): void {
    this.write(
      this.api.cancel(!this.overview()?.subscription?.cancel_at_period_end),
    );
  }
  changePage(delta: number): void {
    this.invoicePage.update((v) => Math.max(1, Math.min(this.lastPage(), v + delta)));
    this.load();
  }
  private write(operation: Observable<unknown>): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(false);
    this.saved.set(false);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.saved.set(true);
        this.quote.set(null);
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }
}
