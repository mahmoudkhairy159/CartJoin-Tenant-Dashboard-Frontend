import { I18nService } from '@core/i18n/i18n.service';
import { TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export type TenantAdminStatusLabels = Readonly<Record<0 | 1, string>>;

export function tenantAdminActiveLabels(i18n: I18nService): TenantAdminStatusLabels {
  return {
    0: i18n.instant('tenantAdmins.status.inactive'),
    1: i18n.instant('tenantAdmins.status.active'),
  };
}

export function tenantAdminBlockedLabels(i18n: I18nService): TenantAdminStatusLabels {
  return {
    0: i18n.instant('tenantAdmins.status.notBlocked'),
    1: i18n.instant('tenantAdmins.status.blocked'),
  };
}

/**
 * Thin-list projection: detail-only phone, username, history and timestamps stay
 * absent.
 *
 * There is no owning-store column. Every row belongs to the acting store, so it
 * would repeat one value down the page; the platform-admin list needs it because
 * its rows span tenants.
 */
export function tenantAdminColumns(
  i18n: I18nService,
  activeLabels: TenantAdminStatusLabels,
  blockedLabels: TenantAdminStatusLabels,
): readonly DataTableColumn<TenantAdminListItem>[] {
  return [
    { key: 'id', header: i18n.instant('tenantAdmins.list.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'tenant-admin' as const, id: row.id }),
      cellOwnsReference: true,
      key: 'identity',
      header: i18n.instant('tenantAdmins.list.columns.identity'),
    },
    { key: 'email', header: i18n.instant('tenantAdmins.list.columns.email') },
    {
      reference: (row) => ({ type: 'tenant-role' as const, id: row.role?.id }),
      key: 'role',
      header: i18n.instant('tenantAdmins.list.columns.role'),
      cell: (admin) => admin.role?.name ?? i18n.instant('tenantAdmins.list.noRole'),
    },
    {
      key: 'is_active',
      header: i18n.instant('tenantAdmins.list.columns.active'),
      cell: (admin) => activeLabels[admin.is_active],
    },
    {
      key: 'blocked',
      header: i18n.instant('tenantAdmins.list.columns.blocked'),
      cell: (admin) => blockedLabels[admin.blocked],
    },
    { key: 'actions', header: i18n.instant('tenantAdmins.list.actions') },
  ];
}
