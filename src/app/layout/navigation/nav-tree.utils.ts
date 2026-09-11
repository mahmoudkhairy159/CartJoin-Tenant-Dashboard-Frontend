import { NavItem } from '@core/models/nav-item.model';

export interface FlatNavLink extends NavItem {
  readonly route: string;
  readonly section: string;
}

export function flattenNavLinks(
  items: readonly NavItem[],
  section = 'nav.sections.main',
): readonly FlatNavLink[] {
  return items.flatMap((item) => {
    const itemSection = item.section ?? section;
    if (item.route) {
      return [{ ...item, route: item.route, section: itemSection }];
    }
    return item.children ? flattenNavLinks(item.children, itemSection) : [];
  });
}
