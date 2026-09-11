import { I18nService } from '@core/i18n/i18n.service';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

/**
 * The Tagus table projection.
 *
 * There is no owning-tenant column: every row belongs to the acting store by
 * construction, so a column would repeat the same value on every line.
 */
export function tenantRoleColumns(
  i18n: I18nService,
): readonly DataTableColumn<TenantRoleListItem>[] {
  return [
    { key: 'id', header: i18n.instant('tenantRoles.list.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant-role' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('tenantRoles.list.columns.name'),
    },
    {
      key: 'description',
      header: i18n.instant('tenantRoles.list.columns.description'),
      cell: (role) => role.description ?? i18n.instant('tenantRoles.list.noDescription'),
    },
    {
      key: 'permissionType',
      header: i18n.instant('tenantRoles.list.columns.permissionType'),
    },
    {
      key: 'admins_count',
      header: i18n.instant('tenantRoles.list.columns.adminsCount'),
      cell: (role) => role.admins_count ?? i18n.instant('tenantRoles.detail.emptyValue'),
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('tenantRoles.list.actions') },
  ];
}
