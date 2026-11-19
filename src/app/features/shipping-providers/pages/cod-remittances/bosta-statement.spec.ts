import { describe, expect, it } from 'vitest';
import { BOSTA_STATEMENT_COLUMNS, readBostaStatement } from './bosta-statement';

describe('normalized Bosta statements', () => {
  const header = BOSTA_STATEMENT_COLUMNS.join(',');

  it('keeps tracking zeroes and quoted transfer references intact', () => {
    const result = readBostaStatement(`\uFEFF${header}\r\n00042,"transfer, ""April""",100.25,10.25,90.00,2026-04-22\r\n`);
    expect(result).toEqual([{
      tracking_number: '00042',
      transfer_reference: 'transfer, "April"',
      collected_amount: '100.25',
      fee_amount: '10.25',
      net_amount: '90.00',
      transferred_at: '2026-04-22',
    }]);
  });

  it('rejects malformed quoting and unexpected columns', () => {
    expect(() => readBostaStatement(`${header}\n00042,"unclosed,100,10,90,2026-04-22`)).toThrow();
    expect(() => readBostaStatement(`${header},other\n00042,a,100,10,90,2026-04-22,x`)).toThrow();
  });
});
