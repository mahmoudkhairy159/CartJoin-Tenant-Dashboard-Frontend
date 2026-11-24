import { PermissionKey } from '@core/authorization/permission-keys';

export const NOTIFICATION_CAMPAIGN_PERMISSIONS = {
  show: 'notification-campaigns.show',
  manage: 'notification-campaigns.manage',
  send: 'notification-campaigns.send',
  cancel: 'notification-campaigns.cancel',
} as const satisfies Record<'show' | 'manage' | 'send' | 'cancel', PermissionKey>;
