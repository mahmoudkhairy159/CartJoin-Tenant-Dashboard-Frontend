export interface PermissionGroupView {
  slug: string;
  label: string;
  permissions: readonly {
    key: string;
    label: string;
  }[];
}
