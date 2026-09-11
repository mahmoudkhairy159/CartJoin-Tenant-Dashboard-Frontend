import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import {
  TenantAdminAddressPayload,
  TenantAdminCreatePayload,
  TenantAdminUpdatePayload,
} from '../../models/tenant-admin-payload.model';
import { normalizeOptionalText } from '@shared/utils/text';

export interface TenantAdminAddressFormValue {
  type: TenantAdminAddressType | null;
  phone: string;
  address: string;
  postal_code: string;
  /**
   * The three geography levels, chosen through the shared cascade.
   *
   * They are genuinely writable here — unlike on a branch address, where the
   * form request accepts none of them — and the platform now correlates them:
   * a state must belong to the submitted country and a city to the submitted
   * state, or the write is a 422 on that field.
   */
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
}

export interface TenantAdminFormValue {
  role_id: number | null;
  name: string;
  email: string;
  phone: string;
  username: string;
  birth_date: string;
  password: string;
  password_confirmation: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  address: TenantAdminAddressFormValue;
}

export function toTenantAdminCreatePayload(
  value: TenantAdminFormValue,
  image: File | null,
): TenantAdminCreatePayload {
  const payload: TenantAdminCreatePayload = {
    role_id: value.role_id ?? 0,
    name: value.name,
    email: value.email,
    phone: value.phone,
    password: value.password,
    password_confirmation: value.password_confirmation,
    is_active: value.is_active,
    blocked: value.blocked,
    username: normalizeOptionalText(value.username),
    birth_date: normalizeOptionalText(value.birth_date),
  };
  const address = toAddressPayload(value.address);
  if (address) payload.address = address;
  if (image) payload.image = image;
  return payload;
}

export function toTenantAdminUpdatePayload(
  value: TenantAdminFormValue,
  image: File | null,
): TenantAdminUpdatePayload {
  const { password, password_confirmation, ...base } = toTenantAdminCreatePayload(value, image);
  const changesPassword = Boolean(value.password.trim() || value.password_confirmation.trim());
  return changesPassword ? { ...base, password, password_confirmation } : base;
}

function toAddressPayload(value: TenantAdminAddressFormValue): TenantAdminAddressPayload | null {
  const anyValue = Object.values(value).some((item) => item !== null && String(item).trim() !== '');
  if (!anyValue) return null;
  return {
    address: value.address,
    type: value.type,
    phone: normalizeOptionalText(value.phone),
    postal_code: normalizeOptionalText(value.postal_code),
    // Always sent, including as `null`. The form seeds these from the stored
    // address, so an untouched field re-sends what was already there; sending
    // `null` is how the operator clears a level they deliberately emptied.
    country_id: value.country_id,
    state_id: value.state_id,
    city_id: value.city_id,
  };
}
