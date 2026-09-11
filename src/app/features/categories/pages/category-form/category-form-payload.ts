import {
  CategoryCreatePayload,
  CategoryUpdatePayload,
} from '@domain/models/category.model';
import { normalizeOptionalText } from '@shared/utils/text';

/**
 * Shape of `categoryForm.getRawValue()` — the source every payload is built
 * from. `is_active` stays boolean in the form and converts at the boundary.
 */
export interface CategoryFormValue {
  parent_id: number | null;
  en: CategoryLocaleFormValue;
  ar: CategoryLocaleFormValue;
  sort_order: number | null;
  is_active: boolean;
}

export interface CategoryLocaleFormValue {
  name: string;
  slug: string;
  meta_title: string;
  meta_description: string;
  description: string;
}

export function toCategoryCreatePayload(
  value: CategoryFormValue,
  files: { image: File | null; icon: File | null },
): CategoryCreatePayload {
  const payload: CategoryCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    parent_id: value.parent_id,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  appendFiles(payload, files);
  return payload;
}

/**
 * Identical to create. Neither request rule accepts `tenant_id` on this
 * surface — the controller derives the acting store — so the two payloads have
 * the same shape and the split is kept only because the endpoints differ.
 */
export function toCategoryUpdatePayload(
  value: CategoryFormValue,
  files: { image: File | null; icon: File | null },
): CategoryUpdatePayload {
  const payload: CategoryUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toCategoryUpdatePayloadLocale(value.ar),
    parent_id: value.parent_id,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  appendFiles(payload, files);
  return payload;
}

// The two locale payloads are structurally identical; the separate function
// keeps the recursive type of `toCategoryUpdatePayload` readable.
function toCategoryUpdatePayloadLocale(value: CategoryLocaleFormValue) {
  return toLocalePayload(value);
}

function toLocalePayload(value: CategoryLocaleFormValue) {
  return {
    name: value.name.trim(),
    slug: value.slug.trim(),
    meta_title: normalizeOptionalText(value.meta_title),
    meta_description: normalizeOptionalText(value.meta_description),
    description: normalizeOptionalText(value.description),
  };
}

function appendFiles(
  payload: CategoryCreatePayload | CategoryUpdatePayload,
  files: { image: File | null; icon: File | null },
): void {
  if (files.image) {
    payload.image = files.image;
  }
  if (files.icon) {
    payload.icon = files.icon;
  }
}
