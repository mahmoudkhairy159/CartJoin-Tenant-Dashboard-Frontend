import { AttributeType } from '@domain/enums/attribute-type';
import { TranslationMap } from '@shared/utils/translations';

/**
 * Product attributes — the vocabulary a store's variants are built from.
 *
 * Tenant-only: `Modules/Product/routes/admin-api.php` registers the product
 * apiResource and nothing else, so none of this has a counterpart to port.
 *
 * Three levels, each its own endpoint but all gated on the **single** key
 * `catalog.attributes.manage` — reads included. An operator either manages the
 * whole vocabulary or sees none of it.
 *
 * ```
 * attribute group   "Specifications"      groups attributes for display
 *   attribute       "Colour" (type: 3)    one axis a product can vary along
 *     value         "Red" / #ff0000       one point on that axis
 * ```
 */

export interface AttributeGroupListItem {
  id: number;
  tenant_id: number;
  name: string | null;
  sort_order: number | null;
  created_at: string | null;
  updated_at: string | null;
  translations?: TranslationMap<AttributeNamePayload>;
  /** Present when the controller counted them. */
  attributes_count?: number;
}

export type AttributeGroup = AttributeGroupListItem;

/** One value of an attribute, as embedded on the attribute. */
export interface AttributeValueSummary {
  id: number;
  label: string | null;
  value: string | null;
  color_hex: string | null;
  sort_order: number | null;
  translations?: TranslationMap<AttributeValueLocalePayload>;
}

export interface Attribute {
  id: number;
  tenant_id: number;
  attribute_group_id: number | null;
  name: string | null;
  type: AttributeType;
  /** The backend's own humanized label; prefer the generated enum labels. */
  type_label?: string | null;
  /** Booleans, not `0|1` — the resource re-casts them. */
  is_filterable: boolean;
  is_required: boolean;
  sort_order: number | null;
  created_at: string | null;
  updated_at: string | null;
  translations?: TranslationMap<AttributeNamePayload>;
  attribute_group?: { id: number; name: string | null } | null;
  values?: AttributeValueSummary[];
}

export interface AttributeValue extends AttributeValueSummary {
  tenant_id: number;
  attribute_id: number;
  created_at?: string | null;
  updated_at?: string | null;
}

/** One locale's copy for a group or an attribute. */
export interface AttributeNamePayload {
  name: string;
}

/** One locale's copy for a value: both fields are required. */
export interface AttributeValueLocalePayload {
  label: string;
  value: string;
}

/** `StoreAttributeGroupRequest` — a name per locale, and an optional order. */
export interface AttributeGroupPayload {
  en: AttributeNamePayload;
  ar: AttributeNamePayload;
  sort_order?: number | null;
}

/**
 * `StoreAttributeRequest`.
 *
 * `attribute_group_id` is validated with an `exists` rule scoped to the acting
 * store, so another store's group is a 422 rather than a silent cross-tenant
 * link. `is_filterable` and `is_required` accept `0|1|true|false`.
 *
 * `values` lets a whole attribute be created with its values in one call. The
 * inline shape is per-locale `label` and `value`, both required once `values` is
 * present at all — so an empty inline row is a 422 on two fields, not a
 * silently ignored blank.
 */
export interface AttributePayload {
  en: AttributeNamePayload;
  ar: AttributeNamePayload;
  type: AttributeType;
  attribute_group_id?: number | null;
  is_filterable?: 0 | 1;
  is_required?: 0 | 1;
  sort_order?: number | null;
  values?: InlineAttributeValuePayload[];
}

export interface InlineAttributeValuePayload {
  en: AttributeValueLocalePayload;
  ar: AttributeValueLocalePayload;
  color_hex?: string | null;
  sort_order?: number | null;
}

/** `StoreAttributeValueRequest` — `attribute_id` is required and store-scoped. */
export interface AttributeValuePayload extends InlineAttributeValuePayload {
  attribute_id: number;
}
