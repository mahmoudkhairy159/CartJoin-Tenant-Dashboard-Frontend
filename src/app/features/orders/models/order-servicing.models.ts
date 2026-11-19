import { Paginated } from '@core/models/paginated.model';

export interface BuyerChangeRequest {
  id: number;
  order_item_id: number;
  quantity: number;
  reason: string;
  decision: 'pending' | 'approved' | 'declined';
  revision: number;
  review_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  amendment: {
    id: number;
    status: 'pending' | 'settled' | 'attention' | 'abandoned';
    refund_status: 'not_started' | 'pending' | 'partial' | 'attention' | 'settled';
    refund_counts: { total: number; settled: number; failed: number };
  } | null;
}

export interface BuyerChangeReview {
  decision: 'approve' | 'decline';
  revision: number;
  reason?: string;
}

export interface OrderDraft {
  id: string;
  user_id: number;
  status: 'open' | 'placed' | 'expired' | 'revoked';
  share_url: string | null;
  reminder?: {
    status: 'scheduled' | 'sent' | 'suppressed';
    scheduled_for: string;
    sent_at: string | null;
    suppressed_at: string | null;
  } | null;
  items: { variant_id: number; quantity: number; product_name: string; variant_name: string | null }[];
}

export interface OrderDraftPage extends Paginated<OrderDraft> {
  available: boolean;
  last_30_days: {
    created: number;
    placed: number;
    paid: number;
    reminders_requested?: number;
    reminders_sent?: number;
    reminders_suppressed?: number;
  };
}

export interface CreateOrderDraft {
  request_key: string;
  user_id: number;
  items: { variant_id: number; quantity: number }[];
  remind_buyer?: true;
}
