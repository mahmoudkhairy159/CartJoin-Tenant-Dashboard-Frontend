import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/RecommendationEngine/config/tenant_acl.php` — just two keys, and
 * unusually for this surface they are applied **in the route file** rather
 * than in the controller constructor.
 *
 * `recommendations.show` covers the exclusion list and the performance report;
 * `recommendations.manage` covers all four write routes. There is no separate
 * grant for pinning versus excluding.
 */
export const RECOMMENDATION_PERMISSIONS = {
  show: 'recommendations.show',
  /** Every write: exclusions and pins, create and delete alike. */
  manage: 'recommendations.manage',
} as const satisfies Record<string, PermissionKey>;
