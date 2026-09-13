import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree } from '@angular/router';

import { permissionGuard } from './permission.guard';
import { SessionStore } from '@core/auth/session.store';
import { tenantAdminWithPermissions } from '../../../testing/session.stub';

describe('permissionGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('allows granted permissions and redirects denied permissions', () => {
    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions(['dashboard.show']));

    expect(
      TestBed.runInInjectionContext(() =>
        permissionGuard({ data: { permission: 'dashboard.show' } }, [], {} as never),
      ),
    ).toBe(true);
    const denied = TestBed.runInInjectionContext(() =>
      permissionGuard({ data: { permission: 'settings.manage' } }, [], {} as never),
    );
    expect(denied instanceof UrlTree).toBe(true);
    // `/forbidden` is a child of the authenticated shell, so the denial keeps
    // the sidebar and header around it.
    expect((denied as UrlTree).toString()).toBe('/forbidden');
  });

  it('admits a route requiring any one of several keys', () => {
    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions(['states.show']));

    expect(
      TestBed.runInInjectionContext(() =>
        permissionGuard(
          { data: { permission: ['countries.show', 'states.show', 'cities.show'] } },
          [],
          {} as never,
        ),
      ),
    ).toBe(true);
  });
});
