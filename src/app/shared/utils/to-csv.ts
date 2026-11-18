/**
 * Builds a CSV blob from rows the API returned as **JSON**.
 *
 * This exists because one export on this surface is not a file:
 * `GET /audit-logs/export` answers `AuditLogResource::collection(...)` — up to
 * 10 000 JSON rows — rather than streaming a spreadsheet the way every other
 * export does. Rather than hide that behind a button that saves a `.json` the
 * operator cannot open in a spreadsheet, the client converts.
 *
 * The encoding is deliberately plain RFC 4180: quote every field, double an
 * inner quote, and separate rows with CRLF so Excel reads it without help. A
 * leading BOM is included so Excel detects UTF-8 and does not mangle Arabic.
 */
const BOM = '﻿';

export interface CsvColumn<T> {
  /** Header text, already translated by the caller. */
  header: string;
  value: (row: T) => unknown;
}

export function toCsvBlob<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): Blob {
  const lines = [
    columns.map((column) => escapeCsvField(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => escapeCsvField(column.value(row))).join(',')),
  ];

  return new Blob([BOM + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

/**
 * One field.
 *
 * Objects are JSON-encoded rather than stringified to `[object Object]`: an
 * audit log's `properties` is a nested bag, and its shape is the only reason
 * the row is worth exporting.
 */
function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }

  const text =
    typeof value === 'object' ? JSON.stringify(value) : String(value as string | number | boolean);

  const safeText = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}
