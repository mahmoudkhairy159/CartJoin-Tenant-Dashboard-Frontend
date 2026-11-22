import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';

interface TenantStaffInvitationPayload {
  name: string;
  email: string;
  phone: string;
  role_id: number;
  branch_ids?: number[] | null;
}

export interface TenantStaffInvitation extends TenantStaffInvitationPayload {
  id: number;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  branch_ids: number[] | null;
  expires_at: string;
}

@Injectable({ providedIn: 'root' })
export class TenantStaffInvitationsApi {
  private readonly api = inject(ApiClient);
  private readonly path = 'tenant-admins/invitations';

  list(page: number, perPage: number) {
    return this.api.get<Paginated<TenantStaffInvitation>>(this.path, {
      params: { page, per_page: perPage },
    });
  }

  invite(payload: TenantStaffInvitationPayload) {
    return this.api.post<TenantStaffInvitation>(this.path, payload);
  }

  resend(id: number) {
    return this.api.post<TenantStaffInvitation>(`${this.path}/${id}/resend`);
  }

  revoke(id: number) {
    return this.api.delete<void>(`${this.path}/${id}`);
  }
}
