import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';

import { AuthService } from './auth.service';
import type { TokenResponse } from './auth.models';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { SessionPermissionsHydrator } from '@core/authorization/session-permissions.hydrator';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';
import { tenantAdminWithPermissions, tenantAdminWithoutRole } from '../../../testing/session.stub';

describe('AuthService', () => {
  let service: AuthService;
  let session: SessionStore;
  let storage: TokenStorage;
  let scheduler: { schedule: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  let hydrator: { hydrate: ReturnType<typeof vi.fn> };
  let api: {
    login: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    refreshToken: ReturnType<typeof vi.fn>;
    getInfo: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    api = { login: vi.fn(), logout: vi.fn(), refreshToken: vi.fn(), getInfo: vi.fn() };
    scheduler = { schedule: vi.fn(), cancel: vi.fn() };
    hydrator = { hydrate: vi.fn().mockReturnValue(of(true)) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthApiService, useValue: api },
        { provide: RefreshScheduler, useValue: scheduler },
        { provide: SessionPermissionsHydrator, useValue: hydrator },
      ],
    });
    service = TestBed.inject(AuthService);
    session = TestBed.inject(SessionStore);
    storage = TestBed.inject(TokenStorage);
  });

  it('stores credential and identity after sign-in', () => {
    api.login.mockReturnValue(
      of({ tenant_admin: tenantAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(tenantAdminWithPermissions(['dashboard.show'])));

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(session.credential()?.token).toBe('token');
    expect(session.tenantAdmin()?.username).toBe('tenant_admin_1');
    expect(storage.read()?.token).toBe('token');
    expect(scheduler.schedule).toHaveBeenCalled();
  });

  /**
   * The login body carries no `role`: `Tenant\AuthService::login` eager-loads
   * nothing and `TenantAdminResource` wraps the relation in `whenLoaded()`.
   * Without the follow-up call the session has no `permission_type`, so every
   * guard denies and the operator lands on an empty shell.
   */
  it('completes the identity through get-info because login omits the role', () => {
    api.login.mockReturnValue(
      of({ tenant_admin: tenantAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(tenantAdminWithPermissions(['dashboard.show'])));

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(api.getInfo).toHaveBeenCalled();
    expect(session.tenantAdmin()?.role?.permissions).toEqual(['dashboard.show']);
    expect(hydrator.hydrate).toHaveBeenCalled();
  });

  it('keeps the session when the follow-up identity call fails', () => {
    api.login.mockReturnValue(
      of({ tenant_admin: tenantAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

    let emitted = false;
    service.login({ identity: 'owner', password: 'secret' }).subscribe(() => (emitted = true));

    expect(emitted).toBe(true);
    expect(session.credential()?.token).toBe('token');
    expect(storage.read()?.token).toBe('token');
  });

  it('clears credential and identity on sign-out', () => {
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    session.setTenantAdmin(tenantAdminWithPermissions([]));
    storage.write({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.logout.mockReturnValue(of(undefined));

    service.logout().subscribe();

    expect(session.credential()).toBeNull();
    expect(session.tenantAdmin()).toBeNull();
    expect(storage.read()).toBeNull();
    expect(scheduler.cancel).toHaveBeenCalled();
  });

  it('rehydrates a stored credential via get-info', () => {
    storage.write({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.getInfo.mockReturnValue(of(tenantAdminWithPermissions(['dashboard.show'])));

    service.restore().subscribe((restored) => {
      expect(restored?.username).toBe('tenant_admin_1');
    });

    expect(api.getInfo).toHaveBeenCalled();
    expect(hydrator.hydrate).toHaveBeenCalled();
    expect(session.tenantAdmin()?.username).toBe('tenant_admin_1');
  });

  it('clears silently when session restore fails', () => {
    storage.write({
      token: 'bad',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.getInfo.mockReturnValue(throwError(() => ({ statusCode: 401, message: 'Expired' })));

    service.restore().subscribe((restored) => {
      expect(restored).toBeNull();
    });

    expect(session.credential()).toBeNull();
    expect(storage.read()).toBeNull();
  });
  it('shares scheduled and reactive rotation, then permits the next rotation', () => {
    const initial = {
      token: 'old',
      sessionId: 'one-login',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 600000,
    };
    session.setCredential(initial);
    storage.write(initial);
    const reply = new Subject<TokenResponse>();
    api.refreshToken.mockReturnValue(reply);
    const a: string[] = [];
    const b: string[] = [];
    service.refreshToken().subscribe((c) => a.push(c.token));
    service.refreshToken().subscribe((c) => b.push(c.token));
    expect(api.refreshToken).toHaveBeenCalledTimes(1);
    reply.next({ token: 'new', expires_in_minutes: 60, refresh_expires_in_minutes: 1440 });
    reply.complete();
    expect(a).toEqual(['new']);
    expect(b).toEqual(['new']);
    expect(storage.read()?.sessionId).toBe('one-login');
    api.refreshToken.mockReturnValue(of({ token: 'next', expires_in_minutes: 60 }));
    service.refreshToken().subscribe();
    expect(api.refreshToken).toHaveBeenCalledTimes(2);
  });

  it('adopts another tab rotation of the same sign-in without another request', () => {
    session.setCredential({
      token: 'old',
      sessionId: 'one-login',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write({
      token: 'new',
      sessionId: 'one-login',
      expiresAt: 9999999999999,
      refreshableUntil: 9999999999999,
    });
    service.refreshToken().subscribe((c) => expect(c.token).toBe('new'));
    expect(api.refreshToken).not.toHaveBeenCalled();
  });

  it('never replays into or clears a different login from another tab', () => {
    session.setCredential({
      token: 'old',
      sessionId: 'first',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write({
      token: 'other',
      sessionId: 'second',
      expiresAt: 9999999999999,
      refreshableUntil: 9999999999999,
    });
    let rejected = false;
    service.refreshToken().subscribe({
      error: () => {
        rejected = true;
        service.clearSession();
      },
    });
    expect(rejected).toBe(true);
    expect(api.refreshToken).not.toHaveBeenCalled();
    expect(storage.read()?.token).toBe('other');
    expect(session.credential()).toBeNull();
  });
  it('checks shared storage after acquiring the cross-tab rotation lock', async () => {
    session.setCredential({
      token: 'old',
      sessionId: 'same-login',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write(session.credential()!);
    let enterLock!: () => void;
    const requestLock = vi.fn(
      (_name: string, work: () => Promise<unknown>) =>
        new Promise((resolve) => {
          enterLock = () => {
            void work().then(resolve);
          };
        }),
    );
    vi.stubGlobal('navigator', { locks: { request: requestLock } });
    try {
      const result = new Promise<string>((resolve, reject) => {
        service.refreshToken().subscribe({ next: (c) => resolve(c.token), error: reject });
      });
      storage.write({
        token: 'other-tab-renewed',
        sessionId: 'same-login',
        expiresAt: 9999999999999,
        refreshableUntil: 9999999999999,
      });
      enterLock();
      expect(await result).toBe('other-tab-renewed');
      expect(requestLock).toHaveBeenCalledOnce();
      expect(api.refreshToken).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
