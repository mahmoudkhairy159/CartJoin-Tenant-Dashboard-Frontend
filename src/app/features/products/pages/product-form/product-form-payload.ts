import {
  ProductCreatePayload,
  ProductUpdatePayload,
} from '@domain/models/product.model';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `productForm.getRawValue()` — the source every payload is built from. */
export interface ProductFormValue {
  en: { name: string; slug: string; description: string };
  ar: { name: string; slug: string; description: string };
  sku: string;
  slug: string;
  type: ProductType | null;
  status: ProductStatus | null;
  weight_unit: WeightUnit | null;
  categories: readonly number[];
}

/**
 * `{locale}.name` is nullable in the request but NOT NULL in the DB — a blank
 * name passes validation, fails at insert, and surfaces as a 500
 * (products.md Constraint 1). The form therefore requires it client-side.
 */
export function toProductCreatePayload(value: ProductFormValue): ProductCreatePayload {
  const payload: ProductCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
  };

  applyOptionalFields(payload, value);
  if (value.categories.length > 0) {
    payload.categories = [...value.categories];
  }

  return payload;
}

/**
 * `tenant_id` never travels on update — `UpdateProductRequest` has no rule
 * for it, so a client-supplied value would be silently dropped.
 */
export function toProductUpdatePayload(value: ProductFormValue): ProductUpdatePayload {
  const payload: ProductUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
  };

  applyOptionalFields(payload, value);
  // Always sent on update so clearing the last category actually clears it.
  payload.categories = [...value.categories];

  return payload;
}

function applyOptionalFields(
  payload: ProductCreatePayload | ProductUpdatePayload,
  value: ProductFormValue,
): void {
  const sku = normalizeOptionalText(value.sku);
  if (sku) {
    payload.sku = sku;
  }
  const slug = normalizeOptionalText(value.slug);
  if (slug) {
    payload.slug = slug;
  }
  if (value.type !== null) {
    payload.type = value.type;
  }
  if (value.status !== null) {
    payload.status = value.status;
  }
  if (value.weight_unit !== null) {
    payload.weight_unit = value.weight_unit;
  }
}

function toLocalePayload(value: { name: string; slug: string; description: string }) {
  const locale: {
    name: string;
    slug?: string | null;
    description?: string | null;
  } = { name: value.name.trim() };

  const slug = normalizeOptionalText(value.slug);
  if (slug) {
    locale.slug = slug;
  }
  const description = normalizeOptionalText(value.description);
  if (description) {
    locale.description = description;
  }

  return locale;
}
