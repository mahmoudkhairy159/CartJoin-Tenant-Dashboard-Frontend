import { describe, expect, it } from 'vitest';
import { COD_STATEMENT_COLUMNS, readCodStatement } from './cod-statement';

describe('version 2 COD statement fixtures', () => {
  const header = COD_STATEMENT_COLUMNS.join(',');
  const collection = '2,17,Statement-abc,Line-1,00042,2026-11-19,EGP,collection,500.00';
  const adjustment = '2,17,Statement-abc,Line-2,00042,2026-11-19,EGP,adjustment,-0.01';

  it('preserves references, tracking zeroes, and exact signed money strings', () => {
    expect(readCodStatement(`\uFEFF${header}\r\n${collection}\r\n${adjustment}\r\n`)).toEqual({
      version: 2,
      binding_id: 17,
      statement_reference: 'Statement-abc',
      rows: [
        {
          line_reference: 'Line-1',
          tracking_number: '00042',
          occurred_at: '2026-11-19',
          currency: 'EGP',
          type: 'collection',
          amount: '500.00',
        },
        {
          line_reference: 'Line-2',
          tracking_number: '00042',
          occurred_at: '2026-11-19',
          currency: 'EGP',
          type: 'adjustment',
          amount: '-0.01',
        },
      ],
    });
  });

  it('rejects mixed statement identities, versions, and unsupported line types', () => {
    for (const invalid of [
      adjustment.replace(',17,', ',18,'),
      adjustment.replace('Statement-abc', 'Statement-xyz'),
      adjustment.replace(/^2,/, '1,'),
      adjustment.replace(',adjustment,', ',payout,'),
    ]) {
      expect(() => readCodStatement(`${header}\n${collection}\n${invalid}`)).toThrow();
    }
  });
});
