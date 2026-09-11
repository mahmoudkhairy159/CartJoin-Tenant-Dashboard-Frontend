import { Injectable, inject } from '@angular/core';

import { PreferenceStorage } from './preference.storage';

const DEVICE_ID_KEY = 'deviceId';

/**
 * A stable identifier for this browser.
 *
 * It has to outlive both the component and the session: the registration
 * endpoint stores one token per device, so a value regenerated per visit would
 * make "is this browser registered?" permanently false and would accumulate
 * dead tokens on the account with every registration.
 */
@Injectable({ providedIn: 'root' })
export class DeviceIdentityService {
  private readonly preferences = inject(PreferenceStorage);

  readonly deviceId = this.resolve();

  private resolve(): string {
    const stored = this.preferences.read<string | null>(DEVICE_ID_KEY, null);
    if (typeof stored === 'string' && stored.length > 0) {
      return stored;
    }

    const created = generateDeviceId();
    this.preferences.write(DEVICE_ID_KEY, created);
    return created;
  }
}

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
