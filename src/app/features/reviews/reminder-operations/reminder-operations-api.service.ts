import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';

export interface ReminderChannel {
  channel: string;
  status: string;
  reason: string | null;
  attempts: number;
  available_at: string | null;
  accepted_test_at: string | null;
  in_app_available_at: string | null;
}
export interface ReminderWork {
  id: number;
  order_reference: number;
  status: string;
  reason: string | null;
  attempts: number;
  maximum_attempts: number;
  due_at: string | null;
  available_at: string | null;
  deadline_at: string | null;
  accepted_test_at: string | null;
  in_app_available_at: string | null;
  can_retry: boolean;
  legacy_transport_unknown: boolean;
  channels: ReminderChannel[];
}
export interface ReminderAttempt {
  id: number;
  attempted_at: string;
  channel: string;
  outcome: string;
  reason: string | null;
}
export interface ReminderPage<T> {
  items: T[];
  current_page: number;
  last_page: number;
  total: number;
}
export interface ReminderListing extends ReminderPage<ReminderWork> {
  enabled: boolean;
  test_adapter_only: boolean;
}
export interface ReminderDetail {
  work: ReminderWork;
  channels: ReminderChannel[];
  attempts: ReminderPage<ReminderAttempt>;
}
@Injectable({ providedIn: 'root' })
export class ReminderOperationsApiService {
  private readonly api = inject(ApiClient);
  list(page: number) {
    return this.api.get<ReminderListing>('review-reminders', { params: { page, per_page: 20 } });
  }
  show(id: number, page = 1) {
    return this.api.get<ReminderDetail>(`review-reminders/${id}`, {
      params: { page, per_page: 20 },
    });
  }
  retry(id: number, reason: string) {
    return this.api.post<{ queued_for_recheck: boolean }>(`review-reminders/${id}/retry`, {
      reason,
    });
  }
}
