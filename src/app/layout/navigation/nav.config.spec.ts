import { PERMISSION_KEYS } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from './nav.config';

function flatten(items: readonly NavItem[]): NavItem[] {
  return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

/**
 * The routes that are deliberately **not** gated, because the backend gates
 * nothing behind them.
 *
 * `Modules/Notification/routes/tenant-api.php` wraps every route in a single
 * `auth:tenant-api` group and the module ships no `tenant_acl.php`, so an
 * operator's own inbox and their own subscription preferences have no key to
 * check — inventing one would hide an operator's own messages from them
 * (CLAUDE.md, "Surfaces with no permission gate").
 *
 * Anything added here must be justified against the module's route file.
 */
const UNGATED_ROUTES: readonly string[] = ['/notifications/inbox', '/notifications/preferences'];

describe('NAV_ITEMS tenant information architecture', () => {
  it('gates every routed entry on a generated tenant permission key', () => {
    const routed = flatten(NAV_ITEMS).filter(
      (item) => item.route && !UNGATED_ROUTES.includes(item.route),
    );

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

  it('routes every leaf and never leaves a group empty', () => {
    for (const item of flatten(NAV_ITEMS)) {
      if (item.children) {
        expect(item.children.length, `${item.label} is an empty group`).toBeGreaterThan(0);
        expect(item.route, `${item.label} is both a group and a link`).toBeUndefined();
      } else {
        expect(item.route, `${item.label} is a leaf with no route`).toBeTruthy();
      }
    }
  });

  it('never routes two entries to the same page', () => {
    const routes = flatten(NAV_ITEMS)
      .map((item) => item.route)
      .filter((route): route is string => route !== undefined);

    expect(routes).toEqual([...new Set(routes)]);
  });

  /**
   * `SidebarComponent` recurses without a depth limit, but a fourth level of
   * indentation is unreadable in a 260px rail — the deepest row would start
   * past the halfway mark. Three is also the depth Tagus's own "Multi Level
   * Menu" demonstrates.
   */
  it('nests at most three levels deep', () => {
    const depth = (items: readonly NavItem[]): number =>
      items.reduce((max, item) => Math.max(max, item.children ? 1 + depth(item.children) : 1), 0);

    expect(depth(NAV_ITEMS)).toBeLessThanOrEqual(3);
  });

  /**
   * Collapsed, the sidebar is a scan target: every top-level entry plus its
   * section headings should fit one screen without scrolling. Expanded, a
   * panel longer than this is a list to read rather than a menu to choose
   * from.
   */
  it('keeps the collapsed rail and every open panel short', () => {
    expect(NAV_ITEMS.length).toBeLessThanOrEqual(14);

    for (const item of flatten(NAV_ITEMS)) {
      expect(item.children?.length ?? 0, `${item.label} has too many children`).toBeLessThanOrEqual(
        6,
      );
    }
  });

  it('files configuration under its own section, away from the operating surface', () => {
    const sections = NAV_ITEMS.map((item) => item.section);

    expect(new Set(sections)).toEqual(new Set(['nav.sections.main', 'nav.sections.store']));
    // A section renders as one heading over a consecutive run, so a section
    // must never be interrupted and resumed.
    const runs = sections.filter((section, index) => section !== sections[index - 1]);
    expect(runs).toEqual(['nav.sections.main', 'nav.sections.store']);
  });
});
