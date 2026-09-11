import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Notifications carry **no permission keys** on this surface.
 *
 * `Modules/Notification/routes/tenant-api.php` wraps every route in a single
 * `auth:tenant-api` group with no `tenantPermission:` middleware, and
 * `Modules/Notification/config/` ships no `tenant_acl.php`. Every signed-in
 * tenant admin reads their own inbox, marks items read, and manages their topic
 * subscriptions — there is nothing to grant or withhold.
 *
 * Concretely: the eight tenant routes are `GET /notifications`,
 * `GET /notifications/{id}`, `POST /notifications/{id}/mark-as-read`,
 * `POST /notifications/mark-all-as-read`, `GET /notifications/topics`,
 * `GET /notifications/subscriptions`, and the subscribe/unsubscribe pair.
 *
 * The platform admin's broadcast and moderation keys (`notifications.send`,
 * `notifications.resend`, `notifications.destroy`, …) belong to `admin-api` and
 * are absent from the generated tenant `PermissionKey` union, so referencing one
 * here would not compile.
 *
 * **Never gate the header bell, the inbox, or a subscription toggle.** This file
 * exists to record that decision, and its emptiness is the point.
 */
export const NOTIFICATION_PERMISSIONS = {} as const satisfies Record<string, PermissionKey>;
