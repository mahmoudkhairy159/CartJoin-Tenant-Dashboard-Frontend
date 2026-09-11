import { PERMISSION_KEYS } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from './nav.config';

function flatten(items: readonly NavItem[]): NavItem[] {
  return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

describe('NAV_ITEMS tenant information architecture', () => {
  it('gates every routed entry on a generated tenant permission key', () => {
    const routed = flatten(NAV_ITEMS).filter((item) => item.route);

    expect(routed.length).toBeGreaterThan(0);
    for (const item of routed) {
      const keys = Array.isArray(item.permission)
        ? item.permission
        : item.permission
          ? [item.permission]
          : [];

      expect(keys.length, `${item.route} has no permission`).toBeGreaterThan(0);
      for (const key of keys) {
        expect(PERMISSION_KEYS, `${item.route} -> ${key}`).toContain(key);
      }
    }
  });

  it('exposes no platform-admin destination', () => {
    // The tenant guard owns none of these: the acting tenant is implicit, so
    // there is no tenant list, no platform settings, and no vendor back office.
    const forbidden = [
      '/tenants',
      '/admins',
      '/roles',
      '/vendors',
      '/vendor-admins',
      '/vendor-roles',
      '/platform-settings',
      '/feature-flags',
    ];
    const routes = flatten(NAV_ITEMS).map((item) => item.route);

    for (const route of forbidden) {
      expect(routes, `${route} is a platform-admin route`).not.toContain(route);
    }
  });

  it('starts at the dashboard', () => {
    expect(NAV_ITEMS[0]?.route).toBe('/dashboard');
    expect(NAV_ITEMS[0]?.permission).toBe('dashboard.show');
  });
});
