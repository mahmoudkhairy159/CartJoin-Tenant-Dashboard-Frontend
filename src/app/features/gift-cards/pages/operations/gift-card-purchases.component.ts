import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';

interface OfferDraft {
  name: string;
  currency_id: number | null;
  amount: string;
  status: number;
}

interface Offer extends OfferDraft {
  public_id: string;
  currency_code: string;
}

interface Purchase {
  public_id: string;
  status: string;
  amount: string;
  currency_id: number;
  order_id: number;
  invoice_id: number;
  deliver_at: string | null;
  activated_at: string | null;
  created_at: string;
  review_reason: string | null;
  can_decide_chargeback?: boolean;
  chargeback_evidence_reference?: string | null;
}

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, AlertComponent, EmptyStateComponent, LoadingBlockComponent, DatePipe, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './gift-card-purchases.component.html',
  styleUrl: './gift-card-operations.scss',
})
export class GiftCardPurchasesComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly offers = signal<Offer[] | undefined>(undefined);
  readonly purchases = signal<Paginated<Purchase> | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly selectedOffer = signal<Offer | undefined>(undefined);
  readonly selectedPurchase = signal<Purchase | undefined>(undefined);
  readonly draft = signal<OfferDraft | undefined>(undefined);
  readonly providerReference = signal('');
  readonly reason = signal('');
  readonly decision = signal<'confirm' | 'dismiss' | ''>('');

  constructor() { this.loadOffers(); this.loadPurchases(); }

  canManageOffers(): boolean {
    return this.permissionService.hasAny(this.session.tenantAdmin()?.role ?? null, 'gift-cards.purchase-offers.manage');
  }

  canReportChargeback(): boolean {
    return this.permissionService.hasAny(this.session.tenantAdmin()?.role ?? null, 'gift-cards.purchase-reversals.manage');
  }

  loadOffers(): void {
    this.api.get<Offer[]>('gift-card-offers')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.offers.set(rows ?? []), error: (error: ApiError) => this.fail(error) });
  }

  loadPurchases(page = 1): void {
    this.api.get<Paginated<Purchase>>('gift-card-purchases', { params: { page } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.purchases.set(rows), error: (error: ApiError) => this.fail(error) });
  }

  editOffer(offer?: Offer): void {
    this.selectedOffer.set(offer);
    this.draft.set(offer ? {
      name: offer.name, amount: offer.amount, status: offer.status, currency_id: offer.currency_id,
    } : { name: '', amount: '', currency_id: null, status: 1 });
  }

  setField<K extends keyof OfferDraft>(key: K, value: OfferDraft[K]): void {
    this.draft.update((draft) => draft ? { ...draft, [key]: value } : undefined);
  }

  saveOffer(): void {
    const draft = this.draft();
    if (!draft || !this.canManageOffers()) return;
    this.busy.set(true);
    this.error.set('');
    const selected = this.selectedOffer();
    const request = selected
      ? this.api.put(`gift-card-offers/${selected.public_id}`, draft)
      : this.api.post('gift-card-offers', draft);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => { this.draft.set(undefined); this.loadOffers(); }, error: (error: ApiError) => this.fail(error) });
  }

  openPurchase(id: string): void {
    this.api.get<Purchase>(`gift-card-purchases/${id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (purchase) => {
          this.providerReference.set('');
          this.reason.set('');
          this.decision.set('');
          this.selectedPurchase.set(purchase);
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  reportChargeback(): void {
    const purchase = this.selectedPurchase();
    if (!purchase || !this.canReportChargeback() || !this.providerReference().trim() || !this.reason().trim()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.post<Purchase>(`gift-card-purchases/${purchase.public_id}/chargeback-review`, {
      evidence_reference: this.providerReference().trim(),
      reason: this.reason().trim(),
    }).pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.selectedPurchase.set(updated);
          this.reason.set('');
          this.providerReference.set('');
          this.loadPurchases(this.purchases()?.pagination.current_page ?? 1);
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  decideChargeback(): void {
    const purchase = this.selectedPurchase();
    const decision = this.decision();
    if (!purchase || !decision || !this.canReportChargeback() || !this.reason().trim()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.post<Purchase>(`gift-card-purchases/${purchase.public_id}/chargeback-decision`, {
      decision, reason: this.reason().trim(),
    }).pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.selectedPurchase.set(updated);
          this.reason.set('');
          this.decision.set('');
          this.loadPurchases(this.purchases()?.pagination.current_page ?? 1);
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  private fail(error: ApiError): void {
    this.error.set(error.message || 'errors.generic');
  }
}
