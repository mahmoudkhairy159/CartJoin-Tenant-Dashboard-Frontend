export interface OfferDraft {
  name: string;
  currency_id: number | null;
  amount: string;
  status: number;
}

export interface Offer extends OfferDraft {
  public_id: string;
  currency_code: string;
}

export interface Purchase {
  public_id: string;
  status: string;
  amount: string;
  currency_id: number;
  currency_code: string | null;
  order_id: number;
  invoice_id: number;
  deliver_at: string | null;
  activated_at: string | null;
  created_at: string;
  review_reason: string | null;
  can_decide_chargeback?: boolean;
  chargeback_evidence_reference?: string | null;
}

export type ChargebackDecision = 'confirm' | 'dismiss';
