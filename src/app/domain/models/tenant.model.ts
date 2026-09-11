import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantOwner } from './tenant-admin.model';
import { WorkingHour } from './working-hours.model';

export interface TenantTranslation {
  locale: 'en' | 'ar';
  name: string;
  slug: string;
}

/**
 * The acting tenant — this operator's own store.
 *
 * There is **no tenant list and no tenant id in any path** on this surface.
 * `Modules/Tenant/routes/tenant-api.php` exposes a singleton at `/me`, and
 * `TenantController` resolves the id from the guard context, never from the
 * request. The platform-admin dashboard's browse-and-pick screens have no
 * counterpart here, by design: the audit that produced this surface deleted the
 * "browse other tenants" routes outright because they let any tenant admin read
 * another tenant's data.
 *
 * `GET /me` eager-loads `owners`, `workingDays` and `dayOff`, and counts
 * `users` (`TenantController::showWith()` / `showWithCount()`). Note it loads
 * **`workingDays` and `dayOff`, not `workingHours`** — the admin surface loads
 * the latter, so a component ported from there would read a key that is never
 * present. `translations` is not behind a `whenLoaded()`; it arrives
 * unconditionally and is what lets the edit form pre-fill both locale names.
 */
export interface Tenant {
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
  users_count?: number;
  translations: TenantTranslation[];
  /** The open days, each with its slots. */
  working_days?: WorkingHour[];
  /** The closed days. Together with `working_days` this is the whole week. */
  day_off?: WorkingHour[];
  owners?: TenantOwner[];
  /** Loaded by no tenant-surface endpoint; present for completeness only. */
  working_hours?: WorkingHour[];
}

/**
 * `GET /me/suspension-state`.
 *
 * A suspended store still authenticates — the operator can sign in and read —
 * so this is the only way the shell learns the account is inactive. `reason`
 * and `remediation` are English prose from the controller, not translation
 * keys: render them as the fallback under localized copy, never as the only
 * explanation.
 */
export interface TenantSuspensionState {
  status: 'active' | 'suspended';
  reason: string | null;
  remediation: string | null;
}

/**
 * `PUT /me` — `UpdateTenantRequest`.
 *
 * Note what is **not** writable from this surface, though the admin dashboard
 * writes all of it: `type`, `code`, `is_active`, and the slug. A store renames
 * itself and updates its contact details; it does not change its own plan,
 * reactivate itself, or pick its own identifier.
 *
 * `{locale}.name` is required for every supported locale and is unique per
 * locale across tenants. `image` is a file upload, so a payload carrying one
 * travels as `FormData`.
 */
export interface TenantUpdatePayload {
  en: { name: string };
  ar: { name: string };
  email?: string | null;
  phone: string;
  image?: File;
}
