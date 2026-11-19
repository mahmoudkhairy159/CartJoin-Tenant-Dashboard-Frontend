/**
 * Commerce reports — `Modules/Reports`, four routes:
 * `GET /reports/{type}`, `POST /reports/{type}/export`,
 * `GET /reports/exports/{jobId}`, `GET /reports/exports/{jobId}/download`.
 *
 * Four facts shape every screen here:
 *
 * 1. **Reports are precomputed snapshots, not live queries.** `read()` looks
 *    for an **exact** `(granularity, period_start, period_end)` match written
 *    by the nightly `GenerateReportsSnapshotsJob`; a range nobody generated
 *    answers `{report_type, available: false, reason: 'not_yet_available'}`
 *    with HTTP **200**. So "no data" and "not generated" are the same response,
 *    and a screen must say which rather than rendering an empty chart.
 * 2. **The payload shape differs per type** and is not described anywhere: each
 *    generator returns its own map of metrics. The client therefore renders
 *    what it is given — scalars as metrics, arrays as tables — instead of
 *    declaring ten shapes it cannot verify.
 * 3. **An invalid period or date range is a 422 from `abort_unless`**, with no
 *    validation body: `period` must be `daily|weekly|monthly`, both dates must
 *    be `YYYY-MM-DD`, and `from <= to`. All three are enforced client-side so
 *    the operator gets a field-level message instead of a bare 422.
 * 4. **The export job's status vocabulary is its own.** It is lowercase
 *    `queued|processing|ready|failed`, which is **not** the
 *    `QUEUED/PROCESSING/COMPLETED` + `job_id` shape the shared export-job
 *    parser understands — so this model does not reuse it. There is **no
 *    `download_url`**: the finished artifact is fetched by job id on the fixed
 *    authenticated path `reports/exports/{jobId}/download` (same guard,
 *    `reports.export` permission, private no-store JSON).
 */

/**
 * The ten report keys, from `ReportsServiceProvider`'s generator list.
 *
 * ⚠️ **Carried client-side because nothing exposes it.** The list is a literal
 * array in a service provider, not an enum or a config file, so the type
 * generator does not see it and no route returns it. An unregistered type is
 * not an error either — `read()` answers `available: false`, so a typo looks
 * exactly like a report that has not run yet.
 */
export const REPORT_TYPES = [
  'revenue',
  'orders',
  'inventory',
  'coupons',
  'payments',
  'shipping',
  'products',
  'users',
  'refunds',
  'profit',
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export function isReportType(value: string): value is ReportType {
  return (REPORT_TYPES as readonly string[]).includes(value);
}

/** `abort_unless(in_array($granularity, ['daily','weekly','monthly']))`. */
export const REPORT_GRANULARITIES = ['daily', 'weekly', 'monthly'] as const;
export type ReportGranularity = (typeof REPORT_GRANULARITIES)[number];

/**
 * What `GET /reports/{type}` answers.
 *
 * A generated snapshot carries `available: true` and its own `data`; anything
 * else carries `available: false` and a `reason`.
 */
export interface ReportPayload {
  generated_at?: string;
  report_type: string;
  available: boolean;
  /** Only on an unavailable report; `not_yet_available` in practice. */
  reason?: string;
  period_start?: string;
  period_end?: string;
  /** The generator's own map. Shape varies by type and is not documented. */
  data?: Record<string, unknown>;
}

/** The period a report is asked for; the server defaults `to` to `from`. */
export interface ReportQuery {
  period: ReportGranularity;
  from: string;
  to: string;
}

/** `POST /reports/{type}/export` answers exactly this. */
export interface ReportExportDispatch {
  job_id: string;
}

/**
 * `GET /reports/exports/{jobId}`.
 *
 * Lowercase, and `ready` rather than `completed` — a vocabulary this module
 * does not share with the generic export jobs. The status is also scoped to
 * the actor that queued it: someone else's job id is a **404**, not a 403.
 * `ready` carries `expires_at`; `failed` may carry a server `reason`
 * (`definition_changed`, `access_revoked`). No URL is ever part of the
 * payload — the artifact is downloaded by job id.
 */
export type ReportExportStatusValue = 'queued' | 'processing' | 'ready' | 'failed';

export interface ReportExportStatus {
  status: ReportExportStatusValue | string;
  /** Present only once `ready`; the artifact dies 24h after dispatch. */
  expires_at?: string | null;
  /** Present only when `failed` — a machine reason for the failure. */
  reason?: string | null;
}

export const REPORT_EXPORT_TERMINAL_STATUSES: readonly ReportExportStatusValue[] = [
  'ready',
  'failed',
];

export function isTerminalReportExportStatus(status: string | null | undefined): boolean {
  return REPORT_EXPORT_TERMINAL_STATUSES.includes(status as ReportExportStatusValue);
}

/** One scalar metric, ready to render. */
export interface ReportMetric {
  key: string;
  value: string | number | boolean | null;
}

/** One tabular section: a list of rows sharing a column set. */
export interface ReportTable {
  key: string;
  columns: readonly string[];
  rows: readonly Record<string, unknown>[];
}

/**
 * Splits a generator's payload into the two things a screen can render
 * honestly: scalars and lists of records.
 *
 * Anything else — a nested object, a list of scalars — is left for the JSON
 * viewer rather than being coerced into a table that would misrepresent it.
 */
export function splitReportData(data: Record<string, unknown> | null | undefined): {
  metrics: readonly ReportMetric[];
  tables: readonly ReportTable[];
  rest: Record<string, unknown> | null;
} {
  const metrics: ReportMetric[] = [];
  const tables: ReportTable[] = [];
  const rest: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data ?? {})) {
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      metrics.push({ key, value: value as string | number | boolean | null });
      continue;
    }

    if (Array.isArray(value) && value.every(isRecord)) {
      tables.push({ key, columns: tableColumns(value), rows: value });
      continue;
    }

    rest[key] = value;
  }

  return {
    metrics,
    tables,
    rest: Object.keys(rest).length > 0 ? rest : null,
  };
}

/** The union of every row's keys, so a sparse row does not lose a column. */
function tableColumns(rows: readonly Record<string, unknown>[]): readonly string[] {
  const columns = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      columns.add(key);
    }
  }
  return [...columns];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** `preg_match('/^\d{4}-\d{2}-\d{2}$/')`, enforced client-side too. */
export const REPORT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidReportRange(from: string, to: string): boolean {
  return (
    REPORT_DATE_PATTERN.test(from) &&
    REPORT_DATE_PATTERN.test(to) &&
    // String comparison is correct for ISO dates, and is what the backend does.
    from <= to
  );
}
