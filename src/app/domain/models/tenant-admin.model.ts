import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { AddressGeoNames } from '@domain/models/geo.model';
import { TenantRoleListItem } from './tenant-role.model';

/** Compact row used by the store owners picker. */
export interface TenantAdminOption {
  id: number;
  name: string;
  email: string;
  image_url: string | null;
}

/** Nested owner row returned with `GET /me`. */
export interface TenantOwner extends TenantAdminOption {
  tenant_id: number;
  role_id: number;
  is_active: 0 | 1;
  blocked: 0 | 1;
  is_owner: 0 | 1;
  branch_access_restricted?: boolean | 0 | 1;
  deleted_by_user_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One `GET /tenant-admins` row (the detail resource adds the relations below).
 *
 * `role` and `tenant` are optional because every tenant-admin resource wraps
 * them in `whenLoaded()`, and what is loaded varies by endpoint:
 *
 * | Endpoint                  | `role`  | `tenant` |
 * |---------------------------|---------|----------|
 * | `POST /auth/login`        | absent  | absent   |
 * | `GET /auth/get-info`      | present | absent   |
 * | `POST /auth/update-info`  | present | present  |
 * | `GET /tenant-admins`      | present | present  |
 *
 * The login gap is why `AuthService` follows a successful sign-in with
 * `/auth/get-info` rather than trusting the login body: without `role` there is
 * no `permission_type`, and every permission check would deny.
 *
 * `tenant` is near-useless here anyway — the acting tenant is fixed for the
 * whole session — so read the store's own profile from `GET /me` instead.
 */
export interface TenantAdminListItem {
  id: number;
  tenant_id: number;
  role_id: number;
  name: string;
  email: string;
  image_url: string | null;
  is_active: 0 | 1;
  blocked: 0 | 1;
  is_owner: 0 | 1;
  branch_access_restricted?: boolean | 0 | 1;
  deleted_by_user_at: string | null;
  created_at: string;
  updated_at: string;
  role?: TenantRoleListItem;
  tenant?: TenantAdminTenantSummary;
}

export interface TenantAdminTenantSummary {
  id: number;
  code: string | null;
  type: TenantTypeEnum;
  is_active: 0 | 1;
  email: string | null;
  phone: string;
  image_url: string | null;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
  users_count?: number;
}

export interface TenantAdminAuditActor {
  id: number;
  name: string;
  type: string;
}

/**
 * A tenant administrator's address.
 *
 * Unlike a branch address, the three geo ids **are** writable from this surface
 * (`StoreTenantAdminRequest` accepts `address.country_id` / `state_id` /
 * `city_id`), and they now arrive with their resolved names so the detail
 * screen can render them without a lookup per identifier.
 */
export interface TenantAdminAddress extends AddressGeoNames {
  type: TenantAdminAddressType;
  phone: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string | null;
}

/** Full `GET /tenant-admins/{id}` response. */
export interface TenantAdmin extends TenantAdminListItem {
  username: string | null;
  phone: string;
  birth_date: string | null;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  last_login_at: string | null;
  last_failed_login_at: string | null;
  login_attempts: number;
  /** `whenLoaded('address')` — absent on the auth endpoints. */
  address?: TenantAdminAddress | null;
  /** `whenLoaded('createdBy')` — absent on the auth endpoints. */
  created_by?: TenantAdminAuditActor | null;
  updated_by?: TenantAdminAuditActor | null;
}

/** Replace-all owner payload; an empty array is a valid zero-owner set. */
export interface TenantOwnersPayload {
  owner_ids: number[];
}
