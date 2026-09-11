import { I18nService } from '@core/i18n/i18n.service';

/**
 * The three 0/1 label maps `app-status-chip` renders for a user.
 *
 * Declared once at the feature root because the list and the detail screen show
 * the same chips — a second copy is how one of them ends up saying "Disabled"
 * while the other says "Inactive". Call them inside `translatedComputed()` so
 * they re-evaluate on a runtime language switch.
 */
export type UserStatusLabels = Readonly<Record<0 | 1, string>>;

export function userActiveLabels(i18n: I18nService): UserStatusLabels {
  return {
    0: i18n.instant('users.status.inactive'),
    1: i18n.instant('users.status.active'),
  };
}

export function userBlockedLabels(i18n: I18nService): UserStatusLabels {
  return {
    0: i18n.instant('users.status.notBlocked'),
    1: i18n.instant('users.status.blocked'),
  };
}

export function userVerifiedLabels(i18n: I18nService): UserStatusLabels {
  return {
    0: i18n.instant('users.status.unverified'),
    1: i18n.instant('users.status.verified'),
  };
}
