import { TestBed } from '@angular/core/testing';

import { DeviceIdentityService } from './device-identity.service';

describe('DeviceIdentityService', () => {
  beforeEach(() => localStorage.clear());

  it('reuses the same identifier across injector lifetimes', () => {
    const first = TestBed.inject(DeviceIdentityService).deviceId;

    TestBed.resetTestingModule();
    const second = TestBed.inject(DeviceIdentityService).deviceId;

    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });

  it('persists under the ui namespace so it survives sign-out', () => {
    const id = TestBed.inject(DeviceIdentityService).deviceId;

    expect(localStorage.getItem('ui.deviceId')).toBe(JSON.stringify(id));
  });
});
