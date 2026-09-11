import { BrandCreatePayload, BrandUpdatePayload } from '@domain/models/brand.model';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `brandForm.getRawValue()` — the source every payload is built from. */
export interface BrandFormValue {
  en: { name: string; description: string };
  ar: { name: string; description: string };
  website_url: string;
  sort_order: number | null;
  is_active: boolean;
}

export function toBrandCreatePayload(
  value: BrandFormValue,
  image: File | null,
): BrandCreatePayload {
  const payload: BrandCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    website_url: normalizeOptionalText(value.website_url),
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

/**
 * Create and update take the same shape: the acting store is derived from the
 * token, so there is no `tenant_id` on either.
 */
export function toBrandUpdatePayload(
  value: BrandFormValue,
  image: File | null,
): BrandUpdatePayload {
  const payload: BrandUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    website_url: normalizeOptionalText(value.website_url),
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

function toLocalePayload(value: { name: string; description: string }) {
  return {
    name: value.name.trim(),
    description: normalizeOptionalText(value.description),
  };
}

