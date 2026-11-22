import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';

export interface OwnershipTransfer {
  id: number;
  requested_by_id: number;
  target_admin_id: number;
  reason: string;
  expires_at: string;
}

@Injectable({ providedIn: 'root' })
export class OwnershipTransferApi {
  private readonly api = inject(ApiClient);
  private readonly path = 'me/ownership-transfer';

  pending() {
    return this.api.get<OwnershipTransfer | null>(this.path);
  }

  request(adminId: number, reason: string, currentPassword: string) {
    return this.api.post<OwnershipTransfer>(this.path, { admin_id: adminId, reason, current_password: currentPassword });
  }

  accept(id: number, currentPassword: string) {
    return this.api.post<void>(`${this.path}/${id}/accept`, { current_password: currentPassword });
  }

  cancel(id: number) {
    return this.api.delete<void>(`${this.path}/${id}`);
  }
}
