import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';

export interface CartRecoveryRow {
  id: number;
  cart_reference: number;
  status: string;
  reason: string | null;
  channel: string;
  attempts: number;
  maximum_attempts: number;
  action_at: string;
  available_at: string;
  deadline_at: string;
  accepted_test_at: string | null;
  can_retry: boolean;
}

export interface CartRecoveryPage {
  items: CartRecoveryRow[];
  current_page: number;
  last_page: number;
  total: number;
  enabled: boolean;
  test_adapter_only: boolean;
}

@Injectable({ providedIn: 'root' })
export class CartRecoveryApiService {
  private readonly api = inject(ApiClient);
  list(page: number) {
    return this.api.get<CartRecoveryPage>('cart-recovery', { params: { page, per_page: 20 } });
  }
  retry(id: number, reason: string) {
    return this.api.post<{ queued_for_recheck: boolean }>(`cart-recovery/${id}/retry`, { reason });
  }
}
