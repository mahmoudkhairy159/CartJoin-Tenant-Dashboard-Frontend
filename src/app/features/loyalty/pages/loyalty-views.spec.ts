import { I18nService } from '@core/i18n/i18n.service';
import { LoyaltyAccount } from '@domain/models/loyalty.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { entityCommands } from '@shared/utils/entity-destinations';
import { accountColumns } from './loyalty-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;

function column(key: string): DataTableColumn<LoyaltyAccount> {
  const found = accountColumns(i18n, 'en').find((candidate) => candidate.key === key);
  if (!found) {
    throw new Error(`no ${key} column`);
  }
  return found;
}

function account(tier: LoyaltyAccount['tier']): LoyaltyAccount {
  return {
    public_id: 'acc-uuid',
    user_id: 7,
    tier_id: 3,
    status: 1,
    points_balance: 0,
    reserved_points: 0,
    lifetime_points_earned: 0,
    qualifying_points: 0,
    qualifying_spend_minor: 0,
    tier_qualified_at: null,
    tier_expires_at: null,
    last_activity_at: null,
    tier,
  };
}

describe('accountColumns', () => {
  /**
   * `/loyalty/tiers/:publicId` is uuid-constrained, so the tier link must be
   * keyed on `tier.public_id` — `tier_id` would not address the record.
   */
  it('keys the tier link on the tier public_id, not the numeric tier_id', () => {
    const reference = column('tier').reference?.(
      account({ public_id: 'tier-uuid-1', code: 'GOLD' }),
    );

    expect(reference).toEqual({ type: 'loyalty-tier', id: 'tier-uuid-1' });
    expect(entityCommands('loyalty-tier', reference?.id)).toEqual([
      '/loyalty/tiers',
      'tier-uuid-1',
    ]);
  });

  /** A tier without a public_id has no destination; the code stays as text. */
  it('resolves to no link when the embedded tier carries no public_id', () => {
    const row = account({ code: 'GOLD' });
    const tierColumn = column('tier');

    expect(entityCommands('loyalty-tier', tierColumn.reference?.(row).id)).toBeNull();
    expect(tierColumn.cell?.(row)).toBe('GOLD');
  });
});
