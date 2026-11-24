import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { NotificationUserType } from '@domain/enums/notification-user-type';

export type CampaignAudience = 'all' | 'selected' | 'segment';
export type CampaignStatus = 'draft' | 'scheduled' | 'processing' | 'cancelled' | 'completed' | 'partial' | 'failed';
export type CampaignCopy = Record<'en' | 'ar', { title: string; message: string }>;

export interface CampaignSegmentCriteria {
  language?: 'en' | 'ar';
  purchased_last_days?: number;
}

export interface CampaignSegment {
  id: number;
  name: string;
  criteria: CampaignSegmentCriteria;
}

export interface NotificationCampaign {
  id: number;
  status: CampaignStatus;
  audience_mode: CampaignAudience;
  user_ids: number[] | null;
  segment: CampaignSegmentCriteria | null;
  translations: CampaignCopy;
  action_url: string | null;
  recipients_count: number;
  created_at: string;
  scheduled_at: string | null;
  schedule_timezone?: string;
  channel_availability?: { email?: boolean };
  delivery_counts?: Record<string, Record<string, number>>;
}

export interface CampaignPreview {
  estimated_recipients: number;
  channel_availability?: { email?: boolean };
  translations: CampaignCopy;
  action_url: string | null;
}

export interface CampaignDraft {
  purpose: 'offers';
  user_type: typeof NotificationUserType.CUSTOMER;
  channels: ['email'];
  audience_mode: CampaignAudience;
  user_ids?: number[];
  segment_id?: number;
  translations: CampaignCopy;
  data?: { url: string };
}

@Injectable({ providedIn: 'root' })
export class NotificationCampaignsApiService {
  private readonly api = inject(ApiClient);
  private readonly path = 'notification-campaigns';

  list(page: number, per_page: number): Observable<Paginated<NotificationCampaign> | undefined> {
    return this.api.get<Paginated<NotificationCampaign>>(this.path, { params: { page, per_page } });
  }

  get(id: number): Observable<NotificationCampaign | undefined> {
    return this.api.get<NotificationCampaign>(`${this.path}/${id}`);
  }

  create(draft: CampaignDraft, key: string): Observable<NotificationCampaign | undefined> {
    return this.api.post<NotificationCampaign>(this.path, draft, {
      headers: { 'Idempotency-Key': key },
    });
  }

  update(id: number, draft: CampaignDraft): Observable<NotificationCampaign | undefined> {
    return this.api.put<NotificationCampaign>(`${this.path}/${id}`, draft);
  }

  preview(draft: CampaignDraft): Observable<CampaignPreview | undefined> {
    return this.api.post<CampaignPreview>(`${this.path}/preview`, draft);
  }

  test(draft: CampaignDraft): Observable<{ queued: boolean } | undefined> {
    return this.api.post<{ queued: boolean }>(`${this.path}/test`, draft);
  }

  send(id: number): Observable<NotificationCampaign | undefined> {
    return this.api.post<NotificationCampaign>(`${this.path}/${id}/send`);
  }

  schedule(id: number, scheduled_at: string): Observable<NotificationCampaign | undefined> {
    return this.api.post<NotificationCampaign>(`${this.path}/${id}/schedule`, { scheduled_at });
  }

  cancel(id: number): Observable<NotificationCampaign | undefined> {
    return this.api.post<NotificationCampaign>(`${this.path}/${id}/cancel`);
  }

  segments(): Observable<{ items: CampaignSegment[] } | undefined> {
    return this.api.get<{ items: CampaignSegment[] }>(`${this.path}/segments`);
  }

  saveSegment(name: string, criteria: CampaignSegmentCriteria): Observable<CampaignSegment | undefined> {
    return this.api.post<CampaignSegment>(`${this.path}/segments`, { name, criteria });
  }
}
