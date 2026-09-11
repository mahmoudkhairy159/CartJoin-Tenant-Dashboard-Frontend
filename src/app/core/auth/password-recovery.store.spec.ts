import { TestBed } from '@angular/core/testing';

import { PasswordRecoveryStore } from './password-recovery.store';

describe('PasswordRecoveryStore', () => {
  it('tracks recovery state and clears on abandon', () => {
    const store = TestBed.inject(PasswordRecoveryStore);

    expect(store.canAccess('verify')).toBe(false);
    store.request('admin@example.com');
    expect(store.canAccess('verify')).toBe(true);
    expect(store.canAccess('reset')).toBe(false);
    store.verify('123456');
    expect(store.canAccess('reset')).toBe(true);
    store.clear();
    expect(store.email()).toBeNull();
    expect(store.step()).toBe('request');
  });
});
