import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';

export interface TenantAdminAddressPayload {
  type?: TenantAdminAddressType | null;
  phone?: string | null;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  city_id?: number | null;
  state_id?: number | null;
  country_id?: number | null;
  postal_code?: string | null;
}

/**
 * `StoreTenantAdminRequest`.
 *
 * **No `tenant_id`.** The request rules do not accept it and the controller
 * derives it from the authenticated actor — the rule file says so in a comment
 * of its own. The platform-admin dashboard sends it; this surface must not.
 *
 * `role_id` is validated with
 * `Rule::exists('tenant_roles', 'id')->where('tenant_id', $tenantId)`, so a role
 * belonging to another store is a 422 rather than a silent cross-tenant
 * assignment. The role picker therefore reads from this store's own roles.
 *
 * Uniqueness for `email`, `phone` and `username` is **per tenant**, matching the
 * composite DB uniques — two different stores may legitimately share an address.
 */
export interface TenantAdminCreatePayload {
  role_id: number;
  name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
  username?: string | null;
  birth_date?: string | null;
  image?: File;
  is_active?: 0 | 1;
  blocked?: 0 | 1;
  address?: TenantAdminAddressPayload | null;
}

/** `UpdateTenantAdminRequest` — the password pair becomes optional. */
export type TenantAdminUpdatePayload = Omit<
  TenantAdminCreatePayload,
  'password' | 'password_confirmation'
> & {
  password?: string;
  password_confirmation?: string;
};
