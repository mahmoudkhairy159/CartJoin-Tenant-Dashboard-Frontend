import { MoneyPipe } from '@shared/pipes/money.pipe';
import { Component, LOCALE_ID, inject, input, signal } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';

interface Fulfillment {
  timezone?: string;
  hours?: { day: number; opens: string; closes: string }[] | null;
  delivery_areas?: { country: string; city?: string }[];
  branches: { branch_id: number; can_stock: number; can_fulfill: number }[];
}

interface Placement {
  id: number;
  product_id: number;
  amount: string;
  currency_id: number;
  starts_at: string;
  ends_at: string;
  verified_at: string | null;
  cancelled_at: string | null;
}

@Component({
  selector: 'app-seller-commerce',
  imports: [MoneyPipe,ActionButtonComponent, AlertComponent, EmptyStateComponent, HasPermissionDirective, StatusChipComponent],
  templateUrl: './seller-commerce.component.html',
  styleUrl: './seller-commerce.component.scss',
})
export class SellerCommerceComponent {
  readonly linkId = input.required<number>();
  private readonly api = inject(ApiClient);
  private readonly arabic = inject(LOCALE_ID).startsWith('ar');
  readonly fulfillment = signal<Fulfillment | null>(null);
  readonly placements = signal<Placement[]>([]);
  readonly placementsLoaded = signal(false);
  readonly page = signal(1);
  readonly lastPage = signal(1);
  readonly busy = signal(false);
  readonly message = signal('');

  label(en: string, ar: string): string { return this.arabic ? ar : en; }
  private path(resource: string): string { return `tenant-vendors/${this.linkId()}/${resource}`; }

  loadFulfillment(): void {
    this.busy.set(true);
    this.api.get<Fulfillment>(this.path('fulfillment')).subscribe({
      next: (result) => { this.fulfillment.set(result ?? null); this.busy.set(false); },
      error: (error: Error) => this.fail(error),
    });
  }

  branches(data: Fulfillment): string {
    return data.branches.map(row => [row.branch_id, +row.can_stock, +row.can_fulfill].join(',')).join('\n');
  }

  hours(data: Fulfillment): string {
    return (data.hours ?? []).map(row => [row.day, row.opens, row.closes].join(',')).join('\n');
  }

  areas(data: Fulfillment): string {
    return (data.delivery_areas ?? []).map(row => [row.country, row.city ?? ''].join(',')).join('\n');
  }

  saveFulfillment(event: SubmitEvent, form: HTMLFormElement): void {
    event.preventDefault();
    const values = new FormData(form);
    const rows = (key: string) => String(values.get(key) ?? '').split(/\r?\n/)
      .map(line => line.trim()).filter(Boolean).map(line => line.split(',').map(value => value.trim()));
    this.busy.set(true);
    this.message.set('');
    this.api.put<Fulfillment>(this.path('fulfillment'), {
      timezone: values.get('timezone'),
      hours: values.has('limit_hours') ? rows('hours').map(([day, opens, closes]) => ({ day: Number(day), opens, closes })) : null,
      delivery_areas: rows('areas').map(([country, city]) => ({ country, city: city || null })),
      branches: rows('branches').map(([branch_id, can_stock, can_fulfill]) => ({
        branch_id: Number(branch_id), can_stock: Number(can_stock), can_fulfill: Number(can_fulfill),
      })),
    }).subscribe({
      next: (result) => {
        this.fulfillment.set(result ?? null);
        this.message.set(this.label('Fulfillment settings saved.', 'تم حفظ إعدادات التنفيذ.'));
        this.busy.set(false);
      },
      error: (error: Error) => this.fail(error),
    });
  }

  loadPlacements(page = 1): void {
    this.busy.set(true);
    this.placementsLoaded.set(false);
    this.api.get<{ records: Placement[]; last_page: number }>(this.path('placements'), { params: { page } }).subscribe({
      next: (result) => {
        this.placements.set(result?.records ?? []);
        this.placementsLoaded.set(true);
        this.page.set(page);
        this.lastPage.set(result?.last_page ?? 1);
        this.busy.set(false);
      },
      error: (error: Error) => this.fail(error),
    });
  }

  book(event: SubmitEvent, form: HTMLFormElement): void {
    event.preventDefault();
    const data = new FormData(form);
    const iso = (key: string) => new Date(String(data.get(key))).toISOString().replace(/\.\d{3}Z$/, '+00:00');
    this.busy.set(true);
    this.message.set('');
    this.api.post(this.path('placements'), {
      product_id: Number(data.get('product_id')), amount: data.get('amount'),
      starts_at: iso('starts_at'), ends_at: iso('ends_at'),
    }).subscribe({
      next: () => { form.reset(); this.loadPlacements(); },
      error: (error: Error) => this.fail(error),
    });
  }

  verify(event: SubmitEvent, id: number, reference: string): void {
    event.preventDefault();
    this.busy.set(true);
    this.message.set('');
    this.api.post(this.path(`placements/${id}/verify`), { payment_reference: reference.trim() }).subscribe({
      next: () => this.loadPlacements(this.page()),
      error: (error: Error) => this.fail(error),
    });
  }

  cancel(id: number): void {
    this.busy.set(true);
    this.message.set('');
    this.api.delete(this.path(`placements/${id}`)).subscribe({
      next: () => this.loadPlacements(this.page()),
      error: (error: Error) => this.fail(error),
    });
  }

  private fail(error: Error): void {
    this.busy.set(false);
    this.message.set(error.message || this.label('Request failed.', 'تعذر إتمام الطلب.'));
  }
}
