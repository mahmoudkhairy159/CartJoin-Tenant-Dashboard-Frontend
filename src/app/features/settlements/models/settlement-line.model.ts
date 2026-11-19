export interface SettlementLine {
  id: number;
  source_type: string;
  source_id: number | null;
  source_label: string | null;
  amount: string;
  currency?: { code: string } | null;
  line_type_label: string | null;
  description: string | null;
  effective_at: string | null;
}
