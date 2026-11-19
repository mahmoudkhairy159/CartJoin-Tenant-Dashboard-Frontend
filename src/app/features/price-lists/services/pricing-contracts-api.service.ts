import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { formWriteOptions } from '@shared/forms/form-write-options';

export interface ContractAssignments {
  company_id?: number | null;
  location_id?: number | null;
  channel_id?: number | null;
}

export interface ContractCatalog {
  enabled: boolean;
  companies: { id: number; name: string }[];
  locations: { id: number; company_id: number; name: string }[];
  channels: { id: number; name: string; host: string }[];
  memberships: { user_id: number; location_id: number }[];
  assortment: (ContractAssignments & { product_id: number })[];
}

export interface VendorAgreementTerms {
  variant_id: number;
  unit_floor: string;
  allow_stacking: boolean;
  funding_owner: number;
  tenant_funding_per_unit: string;
}

export interface VendorAgreement extends VendorAgreementTerms {
  id: number;
  price_list_version_id: number;
  vendor_id: number;
  state: number;
  terms: { currency_code: string; tiers: { min_quantity: number; price: string }[] };
}

export type CatalogKind = 'companies' | 'locations' | 'channels' | 'memberships' | 'assortment';

@Injectable({ providedIn: 'root' })
export class PricingContractsApi {
  private readonly api = inject(ApiClient);

  catalog() {
    return this.api.get<ContractCatalog>('pricing-contracts');
  }

  save(kind: CatalogKind, data: object) {
    return this.api.post<unknown>(`pricing-contracts/${kind}`, data, formWriteOptions());
  }

  remove(kind: 'memberships' | 'assortment', id: number) {
    return this.api.delete<unknown>(`pricing-contracts/${kind}/${id}`, formWriteOptions());
  }

  agreements(id: number, page: number) {
    return this.api.get<Paginated<VendorAgreement>>(`price-lists/${id}/vendor-agreements`, { params: { page } });
  }

  request(id: number, revision: number, data: VendorAgreementTerms) {
    return this.api.post<VendorAgreement>(`price-lists/${id}/vendor-agreements`,
      { ...data, expected_revision: revision }, formWriteOptions());
  }
}
