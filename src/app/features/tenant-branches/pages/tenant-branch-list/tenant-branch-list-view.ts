import { I18nService } from '@core/i18n/i18n.service';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';

/**
 * Columns for `GET /tenant-branches` — the acting store's own branches only;
 * `TenantBranchController::index()` scopes every row to the authenticated
 * tenant admin's `tenant_id`, so there is no owning-tenant to surface here
 * (that column belongs to the platform admin's cross-tenant oversight screen,
 * not this one). The branch's own `phone`/`email`/timestamps are excluded by
 * `indexSelected()` and serialize as null (B-001), but the address relation's
 * `phone`, `city` and `type` are real, populated columns worth showing. No
 * column is sortable (A-001).
 *
 * The address cell renders the current locale's value, which the platform
 * resolves server-side; the full per-locale set is on the detail screen.
 */
export function buildTenantBranchColumns(
  i18n: I18nService,
): readonly DataTableColumn<TenantBranchListItem>[] {
  const dash = i18n.instant('tenantBranches.detail.emptyValue');

  const columns: DataTableColumn<TenantBranchListItem>[] = [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant-branch' as const, id: row.id }),
      key: 'identity',
      header: i18n.instant('tenantBranches.list.columns.identity'),
    },
    {
      key: 'address',
      header: i18n.instant('tenantBranches.list.columns.address'),
      // A branch's 1:1 address row is created by the API write path, but a
      // branch seeded another way may not have one — never assume it is there.
      cell: (branch) => branch.address?.address ?? dash,
    },
    {
      key: 'city',
      header: i18n.instant('tenantBranches.list.columns.city'),
      cell: (branch) => branch.address?.city?.name ?? dash,
    },
    {
      // Rendered via an `appDataTableCell` template so the number stays LTR.
      key: 'phone',
      header: i18n.instant('tenantBranches.list.columns.phone'),
    },
    {
      key: 'type',
      header: i18n.instant('tenantBranches.list.columns.type'),
      cell: (branch) => branch.address?.type_label ?? dash,
    },
    {
      key: 'status',
      header: i18n.instant('tenantBranches.operations.status'),
      cell: (branch) => branch.status_label ?? i18n.instant('tenantBranches.detail.emptyValue'),
    },
    { key: 'actions', header: i18n.instant('tenantBranches.list.actions') },
  ];

  return columns;
}
