import { PermissionKey } from '@core/authorization/permission-keys';

/** Personal inbox, unread count, dismiss, and topic subscriptions require authentication. */
export const NOTIFICATION_PERMISSIONS = {} as const satisfies Record<string, PermissionKey>;
