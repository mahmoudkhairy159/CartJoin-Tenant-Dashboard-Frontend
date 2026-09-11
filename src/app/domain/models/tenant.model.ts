import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantOwner } from './tenant-admin.model';
import { WorkingHour } from './working-hours.model';

export interface TenantTranslation {
  locale: 'en' | 'ar';
  name: string;
  slug: string;
}

/**
 * One row of `GET /tenants`. `indexSelected()` selects `email`, `phone` and
 * `updated_at` since the 2026-09-10 backend pass (OPEN-13 closed), so the
 * list can carry a contact column; `email` stays nullable per the schema.
 */
export interface TenantListItem {
  id: number;
  code: string | null;
  type: TenantTypeEnum;
  is_active: 0 | 1;
  image_url: string | null;
  name: string;
  slug: string;
  email: string | null;
  phone: string;
  created_at: string;
  updated_at: string;
  users_count: number;
}

/**
 * `GET /tenants/{id}` eager-loads `workingHours.slots` and `owners`, so those
 * two `whenLoaded()` branches arrive on show. They remain optional here because
 * list payloads use the same base type without either relation. The remaining
 * branches (`working_days`, `day_off`, `tenant_admins`, `created_by`, and
 * `updated_by`) are still not loaded by the platform-admin controller.
 *
 * `translations` is NOT behind a `whenLoaded()` — it arrives unconditionally
 * (R-002) and is what lets the edit form pre-fill both locale names.
 */
export interface Tenant extends TenantListItem {
  translations: TenantTranslation[];
  working_hours?: WorkingHour[];
  owners?: TenantOwner[];
}
