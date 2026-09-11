import {
  TenantBranchAddressPayload,
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../../models/tenant-branch-payload.model';
import { LatLng } from '@core/maps/geocoding.service';
import { BranchAddressType } from '@domain/enums/branch-address-type';
import { normalizeOptionalText } from '@shared/utils/text';

/** One locale's text inputs, as the form group holds them. */
export interface TenantBranchLocaleFormValue {
  name: string;
}

export interface TenantBranchAddressFormValue {
  en: { address: string };
  ar: { address: string };
  type: BranchAddressType | null;
  phone: string;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string;
  location: LatLng | null;
}

/** Shape of `branchForm.getRawValue()` — the source every payload is built from. */
export interface TenantBranchFormValue {
  en: TenantBranchLocaleFormValue;
  ar: TenantBranchLocaleFormValue;
  address: TenantBranchAddressFormValue;
  phone: string;
  email: string;
}

/**
 * Which write-only fields the operator actually touched.
 *
 * The platform never returns branch `phone`/`email` (B-001), so the edit form
 * renders them blank whatever is stored. Sending the blank back would erase a
 * real value the operator never saw — so on update they are sent only when
 * dirty. See {@link toTenantBranchUpdatePayload}.
 */
export interface TenantBranchTouchedFields {
  phone: boolean;
  email: boolean;
}

export function toTenantBranchCreatePayload(
  value: TenantBranchFormValue,
): TenantBranchCreatePayload {
  return {
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    address: toAddressPayload(value),
    // On create there is nothing to preserve, so a blank field is an
    // unambiguous "no phone" and is sent as null.
    phone: normalizeOptionalText(value.phone),
    email: normalizeOptionalText(value.email),
  };
}

/**
 * `tenant_id` has no rule in `UpdateTenantBranchRequest` and no path to change
 * after creation, so it is stripped here — a stale form model can never
 * submit it (FR-022). The service strips it again at its own boundary.
 */
export function toTenantBranchUpdatePayload(
  value: TenantBranchFormValue,
  touched: TenantBranchTouchedFields,
): TenantBranchUpdatePayload {
  const payload: TenantBranchUpdatePayload = {
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    address: toAddressPayload(value),
  };

  // An absent key is left untouched by the platform's `update()`; a null key
  // overwrites. Only send what the operator actually edited (B-001).
  if (touched.phone) {
    payload.phone = normalizeOptionalText(value.phone);
  }

  if (touched.email) {
    payload.email = normalizeOptionalText(value.email);
  }

  return payload;
}

/**
 * Per-locale address text plus the complete flat address metadata accepted by
 * `ValidatesBranchAddress`.
 */
function toAddressPayload(value: TenantBranchFormValue): TenantBranchAddressPayload {
  return {
    en: { address: value.address.en.address },
    ar: { address: value.address.ar.address },
    type: value.address.type,
    phone: normalizeOptionalText(value.address.phone),
    city_id: value.address.city_id,
    state_id: value.address.state_id,
    country_id: value.address.country_id,
    postal_code: normalizeOptionalText(value.address.postal_code),
    latitude: requiredCoordinate(value.address.location?.latitude ?? null, 'latitude'),
    longitude: requiredCoordinate(value.address.location?.longitude ?? null, 'longitude'),
  };
}

/** Coerce HTML number-input strings before bounds checks reach the wire. */
function requiredCoordinate(value: number | null | string, label: string): number {
  const parsed = asNumber(value);
  if (parsed === null) {
    throw new Error(`Branch ${label} must be set before the payload is built.`);
  }
  return parsed;
}

function asNumber(value: number | null | string): number | null {
  if (value === null || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
