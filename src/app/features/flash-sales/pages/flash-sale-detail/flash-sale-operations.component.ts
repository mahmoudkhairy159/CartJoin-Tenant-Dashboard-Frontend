import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { FlashSaleProductPayload } from '@domain/models/flash-sale.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { CampaignReport, FlashSaleOperationsApi, VendorProposal } from '../../services/flash-sale-operations.api';
import { Paginated } from '@core/models/paginated.model';

@Component({
  selector: 'app-flash-sale-operations',
  imports: [ActionButtonComponent, AlertComponent, FormsModule, HasPermissionDirective, PlanActionStatusComponent, TranslatePipe],
  template: `
    @if (enrollmentsEditable()) {
    <section *appHasPermission="'flash-sales.update'" class="mt-4">
      <h6>{{ 'flashOperations.bulkTitle' | translate }}</h6>
      <label class="d-block" for="flash-enrollments">{{ 'flashOperations.bulkHint' | translate }}</label>
      <textarea id="flash-enrollments" rows="4" class="input-control" [ngModel]="bulkText()" (ngModelChange)="bulkText.set($event)"></textarea>
      @if (bulkText().trim()) {
        @if (bulkRows(); as rows) {
          <p>{{ 'flashOperations.bulkPreview' | translate: { count: rows.length } }}</p>
          <ul>
            @for (row of rows; track row.variant_id) {
              <li>#{{ row.variant_id }} · {{ row.sale_price }} · {{ row.stock_limit ?? '—' }} · {{ row.per_buyer_limit ?? '—' }}</li>
            }
          </ul>
          @if (previewCurrent()) {
            <app-action-button variant="primary" [disabled]="!!unavailableReason()" [loading]="busy()" (clicked)="enroll(rows)">{{ 'flashOperations.bulkApply' | translate }}</app-action-button>
          } @else {
            <app-action-button icon="ri-check-double-line" [disabled]="!!unavailableReason()" [loading]="busy()" (clicked)="preview(rows)">{{ 'flashOperations.bulkValidate' | translate }}</app-action-button>
          }
        } @else {
          <p role="alert">{{ 'flashOperations.bulkInvalid' | translate }}</p>
        }
      }
    </section>
    }

    <section *appHasPermission="approvalPermission" class="mt-4">
      <app-action-button icon="ri-inbox-line" [disabled]="busy()" (clicked)="loadProposals()">{{ 'flashOperations.proposals' | translate }}</app-action-button>
      @if (proposals(); as current) {
        @for (row of current.items; track row.id) {
          <div class="mt-3">
            <strong>#{{ row.variant_id }} · {{ row.status_label }}</strong>
            <p>{{ 'flashOperations.vendorTerms' | translate: { vendor: row.vendor_id, price: row.sale_price, stock: row.stock_limit, markdown: row.max_markdown_per_unit } }}</p>
            <p>{{ 'flashOperations.perBuyerLimit' | translate }} {{ row.per_buyer_limit ?? '—' }} · {{ 'flashOperations.allowStacking' | translate }} {{ (row.allow_stacking ? 'flashOperations.yes' : 'flashOperations.no') | translate }}</p>
            @if (row.reason) { <p>{{ row.reason }}</p> }
            @if (row.status === 1) {
              <label [for]="'proposal-reason-' + row.id">{{ 'flashOperations.reason' | translate }}</label>
              <input class="input-control" [id]="'proposal-reason-' + row.id" #reason maxlength="500" />
              <div class="d-flex flex-wrap gap-2 mt-2">
                <app-action-button [disabled]="busy() || !!unavailableReason()" (clicked)="decide(row, 'approve', reason.value)">{{ 'flashOperations.approve' | translate }}</app-action-button>
              <app-action-button variant="danger" [disabled]="busy()" (clicked)="decide(row, 'reject', reason.value)">{{ 'flashOperations.reject' | translate }}</app-action-button>
              </div>
            }
          </div>
        } @empty { <p>{{ 'flashOperations.noProposals' | translate }}</p> }
        @if (current.pagination.current_page > 1) {
          <app-action-button [disabled]="busy()" (clicked)="loadProposals(current.pagination.current_page - 1)">{{ 'flashOperations.previous' | translate }}</app-action-button>
        }
        @if (current.pagination.current_page < current.pagination.last_page) {
          <app-action-button [disabled]="busy()" (clicked)="loadProposals(current.pagination.current_page + 1)">{{ 'flashOperations.next' | translate }}</app-action-button>
        }
      }
    </section>
    <app-plan-action-status [action]="changeAction()" />

    <section *appHasPermission="'reports.show'" class="mt-4">
      <app-action-button icon="ri-bar-chart-line" [disabled]="busy()" (clicked)="loadReport()">{{ 'flashOperations.report' | translate }}</app-action-button>
      @if (report(); as data) {
        @for (item of data.items; track item.variant_id) {
          <p>{{ 'flashOperations.reportRow' | translate: { variant: item.variant_id, held: item.held_units, cod: item.cod_accepted_units, paid: item.paid_units, legacy: item.legacy_counted_units, released: item.released_units, refunded: item.refunded_units, available: item.available_units ?? '—' } }}</p>
        }
        @for (total of data.totals; track total.currency_id) {
          <p>{{ 'flashOperations.reportTotal' | translate: { currency: total.currency_id, sales: total.promo_sales, cost: total.discount_cost } }}</p>
        }
      }
    </section>
    @if (message(); as messageKey) { <app-alert tone="info">{{ messageKey | translate }}</app-alert> }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlashSaleOperationsComponent {
  private readonly api = inject(FlashSaleOperationsApi);
  private readonly enrollment = inject(FlashSalesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly access = inject(TenantFeatureAccessStore);
  readonly campaignId = input.required<number>();
  readonly enrollmentsEditable = input(true);
  readonly published = input(false);
  readonly changeAction = computed(() => this.published() ? 'tenant.flash-sales.expand' : 'tenant.flash-sales.create');
  readonly unavailableReason = computed(() => this.access.reason(this.changeAction()));
  readonly enrollmentsChanged = output<void>();
  readonly approvalPermission = 'flash-sales.approve-proposals' as const;
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly bulkText = signal('');
  private readonly previewed = signal<{ id: number; text: string } | null>(null);
  readonly previewCurrent = computed(() => {
    const preview = this.previewed();
    return preview?.id === this.campaignId() && preview.text === this.bulkText();
  });
  readonly bulkRows = computed(() => parseEnrollments(this.bulkText()));
  readonly proposals = signal<Paginated<VendorProposal> | null>(null);
  readonly report = signal<CampaignReport | null>(null);

  preview(rows: FlashSaleProductPayload[]): void {
    if (this.unavailableReason()) return;
    const id = this.campaignId();
    const text = this.bulkText();
    this.busy.set(true);
    this.message.set(null);
    this.enrollment.previewProducts(id, rows).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => this.previewed.set({ id, text }),
      error: (error) => this.message.set(error.message || 'errors.generic'),
    });
  }

  enroll(rows: FlashSaleProductPayload[]): void {
    if (!this.previewCurrent() || this.unavailableReason()) return;
    const id = this.campaignId();
    this.busy.set(true);
    this.message.set(null);
    this.enrollment.addProducts(id, rows).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        if (id !== this.campaignId()) return;
        this.bulkText.set('');
        this.message.set('flashOperations.updated');
        this.enrollmentsChanged.emit();
      },
      error: (error) => this.message.set(error.message || 'errors.generic'),
    });
  }

  loadProposals(page = 1): void {
    const id = this.campaignId();
    this.busy.set(true);
    this.api.proposals(id, page).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (data) => { if (id === this.campaignId()) this.proposals.set(data ?? null); },
      error: (error) => this.message.set(error.message || 'errors.generic'),
    });
  }

  decide(row: VendorProposal, decision: 'approve' | 'reject', reason: string): void {
    if (decision === 'approve' && this.unavailableReason()) return;
    if (decision === 'reject' && !reason.trim()) {
      this.message.set('flashOperations.rejectionReason');
      return;
    }

    const id = this.campaignId();
    this.busy.set(true);
    this.message.set(null);
    this.api.decide(id, row, decision, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        if (id !== this.campaignId()) return;
        this.enrollmentsChanged.emit();
        this.loadProposals(this.proposals()?.pagination.current_page);
      },
      error: (error) => {
        this.busy.set(false);
        this.message.set(error.message || 'errors.generic');
      },
    });
  }

  loadReport(): void {
    const id = this.campaignId();
    this.busy.set(true);
    this.api.report(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (data) => { if (id === this.campaignId()) this.report.set(data ?? null); },
      error: (error) => this.message.set(error.message || 'errors.generic'),
    });
  }
}

export function parseEnrollments(text: string): FlashSaleProductPayload[] | null {
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length || lines.length > 100) return null;
  const rows: FlashSaleProductPayload[] = [];
  const ids = new Set<number>();
  for (const line of lines) {
    const [variant, price, stock = '', buyer = '', extra] = line.split(',').map((value) => value.trim());
    const id = Number(variant);
    if (extra !== undefined || !Number.isSafeInteger(id) || id < 1 || ids.has(id) || price === undefined || !/^\d{1,8}(?:\.\d{1,2})?$/.test(price)
      || ![stock, buyer].every((value) => value === '' || (/^[1-9]\d{0,8}$/.test(value)))) return null;
    ids.add(id);
    rows.push({ variant_id: id, sale_price: price, stock_limit: stock === '' ? null : Number(stock), per_buyer_limit: buyer === '' ? null : Number(buyer) });
  }
  return rows;
}
