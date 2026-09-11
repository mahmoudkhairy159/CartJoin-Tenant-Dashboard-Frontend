import { BranchAddressType } from '@domain/enums/branch-address-type';

/** `{locale}.name` — one entry per supported locale, mirrored from StoreTenantBranchRequest. */
export interface TenantBranchLocaleNames {
  en: { name: string };
  ar: { name: string };
}

/** One locale's writable address text, per `ValidatesBranchAddress`. */
export interface TenantBranchAddressLocaleFields {
  address: string;
}

/**
 * The address object either branch form request accepts.
 *
 * The street address is translatable and arrives nested under locale keys;
 * metadata and coordinates are language-independent and stay flat.
 */
export interface TenantBranchAddressPayload extends Record<string, unknown> {
  en: TenantBranchAddressLocaleFields;
  ar: TenantBranchAddressLocaleFields;
  type: BranchAddressType | null;
  phone: string | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string | null;
  latitude: number;
  longitude: number;
}

/**
 * `StoreTenantBranchRequest`.
 *
 * **No `tenant_id`.** The rules do not accept it; the acting store comes from
 * the guard context, and branch-name uniqueness is scoped to that same store —
 * two different stores may each have a branch called "Downtown".
 *
 * `phone` and `email` are **optional** on purpose. The platform never returns
 * them, so the edit form cannot show the operator what is stored; sending
 * `null` for a field they never saw would silently erase it. The mapper omits
 * both keys unless the operator actually typed in one, and Laravel's `update()`
 * leaves an absent key untouched.
 */
export interface TenantBranchCreatePayload extends TenantBranchLocaleNames {
  address: TenantBranchAddressPayload;
  phone?: string | null;
  email?: string | null;
}

/** `UpdateTenantBranchRequest` takes the same shape as create. */
export type TenantBranchUpdatePayload = TenantBranchCreatePayload;
