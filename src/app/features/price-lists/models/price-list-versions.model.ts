import { Pagination } from '@core/models/paginated.model';
import { ContractAssignments } from '../services/pricing-contracts-api.service';
import {
  PriceListAudience,
  PriceListEffectiveState,
  PriceListItem,
  PriceListPayload,
} from '@domain/models/price-list.model';

export interface PriceListVersion extends ContractAssignments {
  id: number;
  price_list_id: number;
  revision: number;
  name: string;
  audience_type: PriceListAudience | null;
  user_group_id: number | null;
  user_group_name?: string | null;
  currency_id: number;
  currency_code?: string | null;
  priority: number;
  is_active: boolean;
  valid_from: string | null;
  valid_to: string | null;
  percentage_adjustment: string | null;
  activates_at: string | null;
  published_at: string | null;
  cancelled_at?: string | null;
  effective_state?: PriceListEffectiveState | 'draft' | 'superseded' | 'cancelled';
  items_count?: number;
}

export interface PriceListVersions {
  list_revision: number;
  draft: PriceListVersion | null;
  versions: PriceListVersion[];
  pagination: Pagination;
  active_version_id: number | null;
  tenant_timezone: string;
}

export interface DraftPayload extends PriceListPayload, ContractAssignments {
  percentage_adjustment?: string | null;
}

export interface PriceListTier extends Omit<PriceListItem, 'price' | 'price_list_id'> {
  price: string | null;
}

export interface PriceListDraftItems {
  revision: number;
  page: { data: PriceListTier[]; pagination: Pagination };
}

export interface PriceListTierWrite {
  variant_id: number;
  min_quantity: number;
  price: string | null;
  create_only?: true;
}

export interface PriceListPreviewRequest {
  customer_id: number;
  variant_id: number;
  quantity: number;
  currency_id: number;
  version_id?: number;
  evaluated_at?: string;
  channel_id?: number;
}

export interface PriceListPreview {
  currency: string;
  evaluated_at: string;
  quantity: number;
  live_unit_amount: string | null;
  preview_unit_amount: string | null;
  buyer_company_id?: number | null;
  buyer_location_id?: number | null;
  channel_id?: number | null;
  eligible: boolean;
  reason: string;
  matched_min_quantity: number | null;
}

export interface PriceListCsvJob {
  id: string;
  draft_id: number;
  draft_revision: number;
  row_count: number;
}

export interface PriceListCsvImport extends PriceListCsvJob {
  status: 'queued' | 'processing' | 'ready' | 'invalid' | 'applied' | 'failed';
  errors: readonly { row: number; message: string }[];
  error_count: number;
  applied_revision: number | null;
}

export interface PriceListCsvExport extends PriceListCsvJob {
  status: 'queued' | 'processing' | 'ready' | 'failed';
}
