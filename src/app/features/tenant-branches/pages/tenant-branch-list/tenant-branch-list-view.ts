import { I18nService } from '@core/i18n/i18n.service';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';

/**
 * Columns for the cross-tenant branch list. Every row must surface the owning
 * tenant (FR-012). Phone, email and timestamps are deliberately absent —
 * the platform never populates them (B-001). No column is sortable (A-001).
 *
 * The address cell renders the current locale's value, which the platform
 * resolves server-side; the full per-locale set is on the detail screen.
 */
export function buildTenantBranchColumns(
  i18n: I18nService,
): readonly DataTableColumn<TenantBranchListItem>[] {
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
      cell: (branch) => branch.address?.address ?? i18n.instant('tenantBranches.detail.emptyValue'),
    },
    { key: 'actions', header: i18n.instant('tenantBranches.list.actions') },
  ];

  return columns;
}
