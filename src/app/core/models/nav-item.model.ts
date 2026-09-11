import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * A sidebar entry, rendered by `SidebarComponent` as Tagus accordion sections:
 * consecutive items sharing a `section` are grouped under one Tagus
 * `.sub-title` heading (MAIN / APPS / PAGES in the template), route items
 * become Tagus `sidebar-menu-link`s and parents become `mat-expansion-panel`s.
 */
export interface NavItem {
  label: string;
  icon: string;
  route?: string;
  permission?: PermissionKey | readonly PermissionKey[];
  children?: readonly NavItem[];
  section?: string;
}
