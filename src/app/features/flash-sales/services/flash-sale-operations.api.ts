import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';

export interface VendorProposal {
  id: number;
  vendor_id: number;
  variant_id: number;
  sale_price: string;
  stock_limit: number;
  per_buyer_limit: number | null;
  max_markdown_per_unit: string;
  allow_stacking: boolean;
  revision: number;
  status: number;
  status_label: string;
  reason: string | null;
}

export interface CampaignReport {
  items: Array<{
    variant_id: number;
    stock_limit: number | null;
    held_units: number;
    cod_accepted_units: number;
    paid_units: number;
    legacy_counted_units: number;
    released_units: number;
    refunded_units: number;
    available_units: number | null;
  }>;
  totals: Array<{ currency_id: number; promo_sales: string; discount_cost: string }>;
}

@Injectable({ providedIn: 'root' })
export class FlashSaleOperationsApi {
  private readonly api = inject(ApiClient);

  proposals(id: number, page: number) {
    return this.api.get<Paginated<VendorProposal>>(`flash-sales/${id}/proposals`, { params: { page } });
  }

  decide(id: number, proposal: VendorProposal, decision: 'approve' | 'reject', reason: string) {
    return this.api.post(`flash-sales/${id}/proposals/${proposal.id}/${decision}`, { revision: proposal.revision, reason: reason.trim() || undefined });
  }

  report(id: number) {
    return this.api.get<CampaignReport>(`flash-sales/${id}/report`);
  }
}
