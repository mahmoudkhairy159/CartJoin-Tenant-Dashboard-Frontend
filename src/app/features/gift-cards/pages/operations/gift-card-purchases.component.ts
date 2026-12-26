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
import { Observable, Subscription, finalize } from 'rxjs';

import { GiftCardPurchasesApi } from '../../services/gift-card-purchases-api.service';
import { ChargebackDecision, Offer, OfferDraft, Purchase } from '../../models/gift-card-purchase.model';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';

const purchaseReviewReasons = new Set([
  'chargeback-reported',
  'chargeback-with-spent-value',
  'payment-evidence-mismatch',
  'payment-after-purchase-closure',
  'unexpected-purchase-refund',
  'unsafe-purchase-writeoff',
  'refund-non-execution-unverified',
  'payment-window-expired-with-provider-evidence',
]);

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, AlertComponent, EmptyStateComponent, LoadingBlockComponent, DatePipe, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './gift-card-purchases.component.html',
  styleUrl: './gift-card-operations.scss',
})
export class GiftCardPurchasesComponent {
  private readonly api = inject(GiftCardPurchasesApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly offers = signal<Offer[] | undefined>(undefined);
  readonly purchases = signal<Paginated<Purchase> | undefined>(undefined);
  readonly busy = signal(false);
  readonly offerError = signal('');
  readonly historyError = signal('');
  readonly detailError = signal('');
  readonly saveError = signal('');
  readonly savingDraft = signal<OfferDraft | undefined>(undefined);
  readonly loadingDetail = signal(false);
  private offersRead?: Subscription;
  private historyRead?: Subscription;
  private detailRead?: Subscription;
  private openId?: string;
  private page = 1;
  readonly selectedOffer = signal<Offer | undefined>(undefined);
  readonly selectedPurchase = signal<Purchase | undefined>(undefined);
  readonly draft = signal<OfferDraft | undefined>(undefined);
  readonly providerReference = signal('');
  readonly reason = signal('');
  readonly decision = signal<ChargebackDecision | ''>('');

  constructor() { this.loadOffers(); this.loadPurchases(); }

  reviewLabel(reason: string): string {
    return 'giftCardOps.reviewReasons.' + (purchaseReviewReasons.has(reason) ? reason : 'other');
  }

  canManageOffers(): boolean {
    return this.permissionService.hasAny(this.session.tenantAdmin()?.role ?? null, 'gift-cards.purchase-offers.manage');
  }

  canReportChargeback(): boolean {
    return this.permissionService.hasAny(this.session.tenantAdmin()?.role ?? null, 'gift-cards.purchase-reversals.manage');
  }

  loadOffers(): void {
    this.offersRead?.unsubscribe();
    this.offerError.set('');
    this.offersRead = this.api.offers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => this.offers.set(rows ?? []),
      error: (error: ApiError) => this.offerError.set(error.message || 'errors.generic'),
    });
  }

  loadPurchases(page = 1): void {
    this.historyRead?.unsubscribe();
    this.page = page;
    this.historyError.set('');
    this.historyRead = this.api.history(page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => this.purchases.set(rows),
      error: (error: ApiError) => this.historyError.set(error.message || 'errors.generic'),
    });
  }

  editOffer(offer?: Offer): void {
    this.saveError.set('');
    this.selectedOffer.set(offer);
    this.draft.set(offer ? {
      name: offer.name, amount: offer.amount, status: offer.status, currency_id: offer.currency_id,
    } : { name: '', amount: '', currency_id: null, status: 1 });
  }

  setField<K extends keyof OfferDraft>(key: K, value: OfferDraft[K]): void {
    if (this.draft() === this.savingDraft()) return;
    this.draft.update(draft => draft ? { ...draft, [key]: value } : undefined);
  }

  saveOffer(): void {
    const draft = this.draft();
    if (!draft || this.busy() || !this.canManageOffers()) return;
    this.busy.set(true);
    this.saveError.set('');
    this.savingDraft.set(draft);
    this.api.saveOffer(draft, this.selectedOffer()?.public_id)
      .pipe(finalize(() => {
        this.savingDraft.set(undefined);
        this.busy.set(false);
      }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.draft() === draft) this.draft.set(undefined);
          this.loadOffers();
        },
        error: (error: ApiError) => {
          if (this.draft() === draft) this.saveError.set(error.message || 'errors.generic');
        },
      });
  }

  openPurchase(id: string): void {
    this.detailRead?.unsubscribe();
    this.openId = id;
    this.detailError.set('');
    this.selectedPurchase.set(undefined);
    this.resetReview();
    this.loadingDetail.set(true);
    this.detailRead = this.api.purchase(id)
      .pipe(finalize(() => this.loadingDetail.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: purchase => this.selectedPurchase.set(purchase),
        error: (error: ApiError) => this.detailError.set(error.message || 'errors.generic'),
      });
  }

  reportChargeback(): void {
    const purchase = this.selectedPurchase();
    const reference = this.providerReference().trim();
    const reason = this.reason().trim();
    if (this.busy() || !purchase?.activated_at || purchase.status !== 'active' ||
        !this.canReportChargeback() || !reference || !reason) return;
    this.submitReview(purchase, this.api.report(purchase.public_id, reference, reason));
  }

  decideChargeback(): void {
    const purchase = this.selectedPurchase();
    const decision = this.decision();
    const reason = this.reason().trim();
    if (this.busy() || !purchase?.can_decide_chargeback || !decision ||
        !this.canReportChargeback() || !reason) return;
    this.submitReview(purchase, this.api.decide(purchase.public_id, decision, reason));
  }

  private submitReview(purchase: Purchase, request: Observable<Purchase | undefined>): void {
    this.busy.set(true);
    this.detailError.set('');
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          if (this.openId === purchase.public_id) {
            this.detailRead?.unsubscribe();
            this.selectedPurchase.set(updated);
            this.resetReview();
          }
          this.loadPurchases(this.page);
        },
        error: (error: ApiError) => {
          if (this.openId === purchase.public_id) this.detailError.set(error.message || 'errors.generic');
        },
      });
  }

  private resetReview(): void {
    this.providerReference.set('');
    this.reason.set('');
    this.decision.set('');
  }
}
