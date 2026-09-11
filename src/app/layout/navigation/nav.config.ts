import { NavItem } from '@core/models/nav-item.model';

/**
 * The single source of the sidebar, the header's apps launcher, and nav search.
 *
 * Labels are i18n keys, icons are Remix (`ri-*`), and every `permission` is a
 * key from the generated tenant `PermissionKey` union — `NavItem` types the
 * field, so an invented or admin-surface key fails to compile.
 *
 * **This list grows one group per phase.** An entry is only added once its route
 * actually resolves, so the sidebar never offers a link that dead-ends. The
 * complete planned information architecture lives in
 * `tenant-dashboard-frontend-documentation/frontend-implementation-plan.md`.
 *
 * Groups still to come: My Store, Team, Catalog, Inventory, Customers & Vendors,
 * Commerce, Marketing, Finance, Content, Operations.
 */
const MAIN_SECTION = 'nav.sections.main';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
    section: MAIN_SECTION,
  },
];
