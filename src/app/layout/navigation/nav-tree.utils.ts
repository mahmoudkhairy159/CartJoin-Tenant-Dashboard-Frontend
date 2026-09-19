import { NavItem } from '@core/models/nav-item.model';

export interface FlatNavLink extends NavItem {
  readonly route: string;
  readonly section: string;
  /**
   * Ancestor labels from the section's top-level entry down to the link's
   * parent, outermost first. With a three-level tree the section alone no
   * longer locates a page — "Main" is true of almost everything — so nav
   * search shows this instead.
   */
  readonly trail: readonly string[];
}

export function flattenNavLinks(
  items: readonly NavItem[],
  section = 'nav.sections.main',
  trail: readonly string[] = [],
): readonly FlatNavLink[] {
  return items.flatMap((item) => {
    const itemSection = item.section ?? section;
    if (item.route) {
      return [{ ...item, route: item.route, section: itemSection, trail }];
    }
    return item.children
      ? flattenNavLinks(item.children, itemSection, [...trail, item.label])
      : [];
  });
}
