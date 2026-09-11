import { TestBed } from '@angular/core/testing';

import { SessionStore } from './session.store';

describe('SessionStore', () => {
  let store: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(SessionStore);
  });

  it('derives the access expiry and the refresh window separately', () => {
    const before = Date.now();
    const credential = store.setCredentialFromToken({
      token: 'jwt',
      expires_in_minutes: 60,
      refresh_expires_in_minutes: 20_160,
    });

    expect(credential.expiresAt - before).toBeGreaterThanOrEqual(60 * 60_000);
    expect(credential.refreshableUntil - before).toBeGreaterThanOrEqual(20_160 * 60_000);
    expect(credential.refreshableUntil).toBeGreaterThan(credential.expiresAt);
    expect(store.isAuthenticated()).toBe(true);
  });

  // A backend that predates the refresh window must not be treated as if the
  // session were renewable for longer than it demonstrably is.
  it('falls back to the access expiry when no refresh window is advertised', () => {
    const credential = store.setCredentialFromToken({
      token: 'jwt',
      expires_in_minutes: 60,
    } as never);

    expect(credential.refreshableUntil).toBe(credential.expiresAt);
  });

  it('never reports a refresh window shorter than the access token', () => {
    const credential = store.setCredentialFromToken({
      token: 'jwt',
      expires_in_minutes: 120,
      refresh_expires_in_minutes: 30,
    });

    expect(credential.refreshableUntil).toBe(credential.expiresAt);
  });
});
