import { PermissionKey } from '@core/authorization/permission-keys';

export const FEATURE_POLICY_PERMISSIONS = {
  manage: 'feature-policies.manage',
} as const satisfies Record<string, PermissionKey>;
