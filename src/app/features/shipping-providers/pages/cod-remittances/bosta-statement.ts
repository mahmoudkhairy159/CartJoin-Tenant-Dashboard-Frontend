export const BOSTA_STATEMENT_COLUMNS = [
  'tracking_number',
  'transfer_reference',
  'collected_amount',
  'fee_amount',
  'net_amount',
  'transferred_at',
] as const;

export type BostaStatementRow = Record<(typeof BOSTA_STATEMENT_COLUMNS)[number], string>;

export function readBostaStatement(source: string): BostaStatementRow[] {
  const rows = readCsv(source.replace(/^\uFEFF/, ''));
  const headers = rows.shift()?.map((cell) => cell.trim().toLowerCase()) ?? [];
  if (
    headers.length !== BOSTA_STATEMENT_COLUMNS.length ||
    !BOSTA_STATEMENT_COLUMNS.every((column) => headers.includes(column)) ||
    rows.length === 0 ||
    rows.length > 100
  ) {
    throw new Error('Invalid statement header or row count');
  }

  return rows.map((row) => {
    if (row.length !== headers.length || row.some((cell) => cell.trim() === '')) {
      throw new Error('Each statement row must contain all required values');
    }

    return {
      tracking_number: row[headers.indexOf('tracking_number')]!.trim(),
      transfer_reference: row[headers.indexOf('transfer_reference')]!.trim(),
      collected_amount: row[headers.indexOf('collected_amount')]!.trim(),
      fee_amount: row[headers.indexOf('fee_amount')]!.trim(),
      net_amount: row[headers.indexOf('net_amount')]!.trim(),
      transferred_at: row[headers.indexOf('transferred_at')]!.trim(),
    };
  });
}

export function readCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let afterQuote = false;

  function endField(): void {
    row.push(field);
    field = '';
    afterQuote = false;
  }

  function endRow(): void {
    endField();
    if (row.some((cell) => cell.trim() !== '') || row.length > 1) {
      rows.push(row);
    }
    row = [];
  }

  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else {
        field += char;
      }
    } else if (char === ',') {
      endField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[index + 1] === '\n') {
        index++;
      }
      endRow();
    } else if (char === '"' && field === '' && !afterQuote) {
      quoted = true;
    } else if (afterQuote || char === '"') {
      throw new Error('Invalid quoted field');
    } else {
      field += char;
    }
  }

  if (quoted) {
    throw new Error('Unclosed quoted field');
  }
  endRow();
  return rows;
}
