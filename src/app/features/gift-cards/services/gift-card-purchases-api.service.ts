import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { Offer, OfferDraft, Purchase, ChargebackDecision } from '../models/gift-card-purchase.model';

@Injectable({ providedIn: 'root' })
export class GiftCardPurchasesApi {
  private readonly api = inject(ApiClient);

  offers() {
    return this.api.get<Offer[]>('gift-card-offers');
  }

  saveOffer(draft: OfferDraft, id?: string) {
    return id
      ? this.api.put<Offer>(`gift-card-offers/${id}`, draft)
      : this.api.post<Offer>('gift-card-offers', draft);
  }

  history(page: number) {
    return this.api.get<Paginated<Purchase>>('gift-card-purchases', { params: { page } });
  }

  purchase(id: string) {
    return this.api.get<Purchase>(`gift-card-purchases/${id}`);
  }

  report(id: string, reference: string, reason: string) {
    return this.api.post<Purchase>(`gift-card-purchases/${id}/chargeback-review`, {
      evidence_reference: reference, reason,
    });
  }

  decide(id: string, decision: ChargebackDecision, reason: string) {
    return this.api.post<Purchase>(`gift-card-purchases/${id}/chargeback-decision`, { decision, reason });
  }
}
