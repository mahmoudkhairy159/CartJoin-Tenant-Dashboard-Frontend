import { readCsv } from './bosta-statement';

export const COD_STATEMENT_COLUMNS = [
  'version',
  'binding_id',
  'statement_reference',
  'line_reference',
  'tracking_number',
  'occurred_at',
  'currency',
  'type',
  'amount',
] as const;

const LINE_TYPES = ['collection', 'transfer', 'fee', 'adjustment'] as const;
type LineType = (typeof LINE_TYPES)[number];

export interface CodStatementLine {
  line_reference: string;
  tracking_number: string;
  occurred_at: string;
  currency: string;
  type: LineType;
  amount: string;
}

export interface CodStatement {
  version: 2;
  binding_id: number;
  statement_reference: string;
  rows: CodStatementLine[];
}

interface CodEvidence {
  tracking_number: string;
  currency: string;
  booking_id: number | null;
  shipment_id: number | null;
  order_id: number | null;
  payment_id: number | null;
}

export interface CodStatementMatch extends CodStatementLine, CodEvidence {
  disposition: 'matched' | 'unmatched' | 'replayed';
  reason: string | null;
}

interface CodStatementReview extends CodEvidence {
  expected_amount: string | null;
  transfer_amount: string | null;
  variance_amount: string | null;
  reason: string;
}

export interface CodStatementResult {
  version: 2;
  binding_id: number;
  statement_reference: string;
  batch_id: number | null;
  replayed: boolean;
  recheck_available: boolean;
  rows: CodStatementMatch[];
  reviews: CodStatementReview[];
}

export function readCodStatement(source: string): CodStatement {
  const records = readCsv(source.replace(/^\uFEFF/, ''));
  const headers = records.shift();
  if (
    headers?.join(',') !== COD_STATEMENT_COLUMNS.join(',') ||
    records.length < 1 ||
    records.length > 100
  ) {
    throw new Error('Invalid COD statement header or row count');
  }

  const [, binding, statementReference] = records[0]!.map((value) => value.trim());
  const bindingId = Number(binding);
  if (
    !/^\d+$/.test(binding ?? '') ||
    !Number.isSafeInteger(bindingId) ||
    bindingId < 1 ||
    !statementReference
  ) {
    throw new Error('Invalid COD statement identity');
  }

  const rows = records.map((record) => {
    const [
      version,
      rowBinding,
      reference,
      lineReference,
      trackingNumber,
      date,
      currency,
      lineType,
      amount,
    ] = record.map((value) => value.trim());
    const type = LINE_TYPES.find((option) => option === lineType);
    if (
      record.length !== headers.length ||
      version !== '2' ||
      rowBinding !== binding ||
      reference !== statementReference ||
      !lineReference ||
      !trackingNumber ||
      !date ||
      !currency ||
      !type ||
      !amount
    ) {
      throw new Error('Invalid COD line or mixed statement identity');
    }

    return {
      line_reference: lineReference,
      tracking_number: trackingNumber,
      occurred_at: date,
      currency,
      type,
      amount,
    };
  });
  return { version: 2, binding_id: bindingId, statement_reference: statementReference, rows };
}
