export interface PermissionCatalogueEntry {
  key: string;
  name: string;
}

export interface PermissionCatalogueGroup {
  name: string;
  sort: number;
  permissions: PermissionCatalogueEntry[];
}

export type PermissionCatalogue = Record<string, PermissionCatalogueGroup>;

export interface PermissionGroupView {
  slug: string;
  label: string;
  permissions: readonly {
    key: string;
    label: string;
  }[];
}
