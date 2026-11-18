import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
export interface PublicationOffer {
  product_id: number;
  name: Record<string, string>;
  opted_in: number;
  status: number;
  revision: number;
  review_notes: string | null;
  synced_at: string | null;
  sync_error: string | null;
}
export interface PublicationWorkspace {
  store: {
    opted_in: number;
    status: number;
    revision: number;
    storefront_url: string;
    review_notes: string | null;
  } | null;
  offers: PublicationOffer[];
  pagination: { current_page: number; last_page: number };
}
export interface PublicationCatalog {
  data: { id: number; name: Record<string, string> }[];
  pagination: { current_page: number; last_page: number };
}
@Injectable({ providedIn: 'root' })
export class DiscoveryApiService extends CrudApiService<PublicationOffer> {
  constructor() {
    super(inject(ApiClient), 'discovery');
  }
  workspace(page = 1) {
    return this.api.get<PublicationWorkspace>('discovery', { params: { page } });
  }
  catalog(search = '', page = 1) {
    return this.api.get<PublicationCatalog>('discovery/catalog', { params: { search, page } });
  }
  store(opted_in: boolean, storefront_url: string) {
    return this.api.put<PublicationWorkspace>('discovery/store', {
      opted_in,
      ...(storefront_url ? { storefront_url } : {}),
    });
  }
  offer(product: number, opted_in: boolean) {
    return this.api.put<PublicationWorkspace>(`discovery/offers/${product}`, { opted_in });
  }
}
