import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';

export interface StorefrontDomain {
  id: number;
  hostname: string;
  status: 'pending' | 'verified' | 'revoked';
  is_primary: boolean;
  txt_name: string | null;
  txt_value: string | null;
  canonical_url: string | null;
}

@Injectable({ providedIn: 'root' })
export class StorefrontDomainsApi {
  private readonly api = inject(ApiClient);

  list() {
    return this.api.get<StorefrontDomain[]>('domains');
  }

  claim(hostname: string) {
    return this.api.post<StorefrontDomain>('domains', { hostname });
  }

  verify(id: number) {
    return this.api.post<StorefrontDomain>(`domains/${id}/verify`);
  }

  primary(id: number) {
    return this.api.put<StorefrontDomain>(`domains/${id}/primary`);
  }

  revoke(id: number) {
    return this.api.delete<StorefrontDomain>(`domains/${id}`);
  }
}
