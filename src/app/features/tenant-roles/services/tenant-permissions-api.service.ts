import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ReferenceDataCache } from '@core/api/reference-data-cache.service';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import {
  TenantPermissionCatalogue,
  TenantPermissionEntry,
  TenantPermissionGroup,
} from '../models/tenant-permission.model';

/**
 * The assignable permission catalogue — `GET /permissions`
 * (`Tenant\PermissionsController::index`).
 *
 * **The path differs from the platform-admin dashboard's `/tenant-permissions`.**
 * There, the catalogue is one of several a platform operator can read; here it
 * is the only one, so it sits at the unqualified path.
 *
 * The response is every module's `config/tenant_acl.php` merged into one map of
 * groups. It is the sole source of what a CUSTOM role may be granted: a key the
 * catalogue omits cannot be saved, because `ValidTenantPermissionKeysRule`
 * rejects it. That is why `UNCATALOGUED_PERMISSION_KEYS` exists separately —
 * `currencies.show` is enforced by a controller but absent here, so it must not
 * be offered as a checkbox that silently fails to persist.
 *
 * The shared reference cache isolates this catalogue by session, tenant and locale.
 */
@Injectable({ providedIn: 'root' })
export class TenantPermissionsApiService {
  private readonly api = inject(ApiClient);
  private readonly cache = inject(ReferenceDataCache);

  catalogue(): Observable<readonly PermissionGroupView[]> {
    return this.cache.read('permission-catalogue', { path: 'permissions' }, () =>
      this.api
        .get<TenantPermissionCatalogue>('permissions')
        .pipe(map((catalogue) => toPermissionGroupViews(catalogue ?? {}))),
    );
  }
}

/**
 * The catalogue is merged from every module's `config/tenant_acl.php`, so one
 * module shipping the wrong shape used to take the whole tenant-role form
 * down: `Inventory` grouped bare key strings under sub-headings instead of
 * `{ name, sort, permissions }`, and `.map()` on the missing array threw
 * before anything rendered.
 *
 * That config is fixed, but one malformed module must not be able to
 * white-screen role editing again — a group with no usable permission list is
 * skipped, and a missing `sort` sorts last rather than poisoning every
 * comparison with `NaN`.
 */
function toPermissionGroupViews(
  catalogue: TenantPermissionCatalogue,
): readonly PermissionGroupView[] {
  return Object.entries(catalogue ?? {})
    .filter(([, group]) => Array.isArray(group?.permissions))
    .sort(([, left], [, right]) => sortWeight(left) - sortWeight(right))
    .map(([slug, group]) => ({
      slug,
      label: displayGroupLabel(slug, group),
      permissions: group.permissions.map((permission) => ({
        key: permission.key,
        label: displayPermissionLabel(permission),
      })),
    }));
}

function sortWeight(group: TenantPermissionGroup): number {
  return Number.isFinite(group?.sort) ? group.sort : Number.MAX_SAFE_INTEGER;
}

function displayGroupLabel(slug: string, group: TenantPermissionGroup): string {
  return readableCatalogueLabel(group.name, slug);
}

function displayPermissionLabel(permission: TenantPermissionEntry): string {
  return readableCatalogueLabel(permission.label ?? permission.name, permission.key);
}

/**
 * The backend sometimes returns Laravel translation identifiers rather than
 * resolved copy. Humanize their final segment so a raw identifier is never
 * rendered; tenant permission keys themselves remain opaque and untouched.
 */
function readableCatalogueLabel(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return fallback;
  }
  if (!trimmed.includes('::')) {
    return trimmed;
  }

  const leaf = trimmed.split('.').at(-1) ?? trimmed;
  const words = leaf.replace(/[-_]+/g, ' ').trim();
  return words ? words[0]!.toUpperCase() + words.slice(1) : fallback;
}
