import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlSegment, UrlTree } from '@angular/router';

import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

describe('auth and guest guards', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('redirects anonymous users with returnUrl', () => {
    const result = TestBed.runInInjectionContext(() =>
      authGuard({}, [new UrlSegment('dashboard', {})], {} as never),
    ) as UrlTree;

    expect(result.toString()).toContain('/auth/login');
    expect(result.toString()).toContain('returnUrl=%2Fdashboard');
  });

  it('allows authenticated users and redirects guests away from auth pages', () => {
    TestBed.inject(SessionStore).setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });

    expect(TestBed.runInInjectionContext(() => authGuard({}, [], {} as never))).toBe(true);
    expect(
      TestBed.runInInjectionContext(() => guestGuard({}, [], {} as never)) instanceof UrlTree,
    ).toBe(true);
  });

  // The access token is short lived (an hour), so an expired one is the normal
  // state for anyone returning after a break. Gating entry on `expiresAt` would
  // sign them out despite a session good for another fortnight.
  it('admits a session whose access token expired but is still refreshable', () => {
    TestBed.inject(TokenStorage).write({
      token: 'stale-access',
      expiresAt: Date.now() - 60_000,
      refreshableUntil: Date.now() + 14 * 24 * 60 * 60_000,
    });

    expect(TestBed.runInInjectionContext(() => authGuard({}, [], {} as never))).toBe(true);
  });

  // An expired credential left in storage used to admit the administrator to the
  // dashboard, where every request then 401'd. It only appeared to work because
  // app-init restore happened to clear it first.
  it('treats a credential past its refresh window as anonymous', () => {
    TestBed.inject(TokenStorage).write({
      token: 'stale',
      expiresAt: Date.now() - 1000,
      refreshableUntil: Date.now() - 1000,
    });

    expect(
      TestBed.runInInjectionContext(() => authGuard({}, [], {} as never)) instanceof UrlTree,
    ).toBe(true);
    expect(TestBed.runInInjectionContext(() => guestGuard({}, [], {} as never))).toBe(true);
  });
});
