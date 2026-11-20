import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslationMap } from '@shared/utils/translations';
import { BannerPlacement } from '@domain/enums/banner-placement';

/** `BannerTranslation` fields — title/subtitle/description/slug per locale. */
export interface BannerTranslationFields {
  title: string | null;
  subtitle: string | null;
  description: string | null;
  slug: string | null;
}

export type BannerTranslations = TranslationMap<BannerTranslationFields>;

export const BANNER_DESTINATION_TYPES = ['product', 'category', 'page', 'flash_sale'] as const;
export type BannerDestinationType = (typeof BANNER_DESTINATION_TYPES)[number];
export type BannerPublicationState = 'draft' | 'scheduled' | 'live' | 'ended' | 'paused';

/**
 * One row shape for list **and** detail (`BannerResource` backs both).
 * `tenant` is declared `whenLoaded` but the admin controller eager-loads only
 * `['translations']` — so `tenant` is absent everywhere and the owning-tenant
 * column resolves client-side from the dropdown cache (same as Brands).
 */
export interface Banner {
  id: number;
  tenant_id: number;
  /** Raw S3 storage keys — never render as URLs. */
  image?: string | null;
  image_url: string | null;
  image_variants?: readonly ImageSource[];
  mobile_image?: string | null;
  mobile_image_url: string | null;
  mobile_image_variants?: readonly ImageSource[];
  link_url: string | null;
  destination_type?: BannerDestinationType | null;
  destination_id?: number | null;
  schedule_state?: BannerPublicationState;
  has_unpublished_changes?: boolean;
  link_target: '_self' | '_blank' | '_parent' | '_top' | null;
  placement: BannerPlacement;
  placement_label?: string;
  placement_key?: string;
  sort_order: number | null;
  is_active: 0 | 1;
  /** ISO-8601 with offset; nullable. */
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string | null;
  created_at: string | null;
  translations?: BannerTranslations;
}

export interface BannerLocalePayload {
  title: string;
  subtitle?: string | null;
  description?: string | null;
}

/**
 * No `tenant_id` on create or update: the request rules do not accept it and the
 * controller derives the acting store from the token. Create and update
 * therefore carry the same shape.
 */
export interface BannerCreatePayload {
  draft?: 1;
  en: BannerLocalePayload;
  ar: BannerLocalePayload;
  image?: File;
  mobile_image?: File;
  link_url?: string | null;
  destination_type?: BannerDestinationType | null;
  destination_id?: number | null;
  link_target?: '_self' | '_blank' | '_parent' | '_top' | null;
  placement: BannerPlacement;
  sort_order?: number | null;
  is_active: 0 | 1;
  starts_at?: string | null;
  ends_at?: string | null;
}

export type BannerUpdatePayload = BannerCreatePayload;
