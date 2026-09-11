/**
 * The spreadsheet-import file rules shared by every async-import resource.
 *
 * `ImportAdminsRequest`, `ImportTenantsRequest`, `ImportTenantBranchesRequest`,
 * `ImportTenantAdminsRequest` and `ImportUsersRequest` all declare the same
 * `mimes:xlsx,xls,csv` + `max:10240` pair, so the check lives here once. A
 * resource that ever diverges declares its own validator rather than editing
 * this one — the per-feature aliases below are the seam for that.
 *
 * Laravel measures a `max` on a file in kilobytes, so `max:10240` is 10240 KB.
 */
export const SPREADSHEET_IMPORT_MAX_BYTES = 10240 * 1024;
export const SPREADSHEET_IMPORT_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;

export type SpreadsheetImportExtension = (typeof SPREADSHEET_IMPORT_EXTENSIONS)[number];

/** What a client-side spreadsheet check can reject a file for. */
export type SpreadsheetImportValidationError = 'invalidExtension' | 'tooLarge';

export function validateSpreadsheetImportFile(
  file: File,
): SpreadsheetImportValidationError | null {
  const extension = file.name.split('.').pop()?.toLowerCase();

  if (
    !extension ||
    !SPREADSHEET_IMPORT_EXTENSIONS.includes(extension as SpreadsheetImportExtension)
  ) {
    return 'invalidExtension';
  }

  if (file.size > SPREADSHEET_IMPORT_MAX_BYTES) {
    return 'tooLarge';
  }

  return null;
}
