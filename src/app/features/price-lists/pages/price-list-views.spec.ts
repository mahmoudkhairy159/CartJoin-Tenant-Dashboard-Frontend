import { I18nService } from '@core/i18n/i18n.service';
import { PriceList, PriceListAudience } from '@domain/models/price-list.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { entityCommands } from '@shared/utils/entity-destinations';
import { priceListColumns } from './price-list-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;
/** Mirrors the module's own `GroupLabelFn`, which it does not export. */
type GroupLabelFn = (id: number | null | undefined) => string | null;

const noGroupName: GroupLabelFn = () => null;

function column(key: string, resolveGroup: GroupLabelFn = noGroupName): DataTableColumn<PriceList> {
  const found = priceListColumns(i18n, 'en', resolveGroup).find(
    (candidate) => candidate.key === key,
  );
  if (!found) {
    throw new Error(`no ${key} column`);
  }
  return found;
}

function priceList(
  userGroupId: number | null,
  audienceType = userGroupId === null ? PriceListAudience.TenantWide : PriceListAudience.CustomerGroup,
): PriceList {
  return {
    id: 4,
    tenant_id: 1,
    user_group_id: userGroupId,
    audience_type: audienceType,
    name: 'Wholesale',
    currency_id: 2,
    is_active: true,
    effective_state: 'live',
    priority: 0,
    priority_selection_enabled: true,
    revision: 1,
    valid_from: null,
    valid_to: null,
    created_at: null,
    updated_at: null,
  };
}

describe('priceListColumns', () => {
  it('links the audience to its user group', () => {
    const reference = column('user_group_id').reference?.(priceList(9));

    expect(reference).toEqual({ type: 'user-group', id: 9 });
    expect(entityCommands('user-group', reference?.id)).toEqual(['/user-groups', 9]);
  });

  /** A tenant-wide list has no group, so "Everyone" stays plain text. */
  it('resolves to no link for a list that applies to everyone', () => {
    const audience = column('user_group_id');

    expect(entityCommands('user-group', audience.reference?.(priceList(null)).id)).toBeNull();
    expect(audience.cell?.(priceList(null))).toBe('priceLists.audience.everyone');
  });

  it('shows an unclassified audience as needing review', () => {
    const audience = column('user_group_id');
    const unclassifiedList = { ...priceList(null), audience_type: null };

    expect(audience.reference?.(unclassifiedList).id).toBeNull();
    expect(audience.cell?.(unclassifiedList)).toBe('priceLists.states.review_required');
  });

  it('labels a saved priority when priority selection is disabled', () => {
    const priority = column('priority');

    expect(priority.cell?.(priceList(null))).toBe('0');
    expect(priority.cell?.({ ...priceList(null), priority_selection_enabled: false })).toBe(
      'priceLists.prioritySaved',
    );
  });

  /** The resolved group name is the label; the link is keyed on the id. */
  it('keeps the resolved group name as the label', () => {
    const audience = column('user_group_id', () => 'Resellers');

    expect(audience.cell?.(priceList(9))).toBe('Resellers');
    expect(audience.reference?.(priceList(9))).toEqual({ type: 'user-group', id: 9 });
  });
});
