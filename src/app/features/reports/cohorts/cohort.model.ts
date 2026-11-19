export type CohortJobStatus = 'queued' | 'processing' | 'ready' | 'failed';
export interface CohortJob {
  id: string;
  status: CohortJobStatus;
}
export interface CohortQuery {
  period: 'monthly';
  from: string;
  to: string;
}
export interface CohortCell {
  offset: number;
  month: string;
  observation: 'complete' | 'partial' | 'future';
  buyers: number | null;
  rate: string | null;
}
export interface CohortRow {
  month: string;
  buyers: number;
  cohort_complete: boolean;
  cells: CohortCell[];
}
export const COVERAGE_FIELDS = [
  'unknown_registration',
  'unknown_relationships',
  'unknown_purchase_identity',
  'unknown_purchase_time',
  'unknown_purchase_provenance',
  'test_excluded',
  'guest_purchase_groups',
] as const;
export interface CohortAcquisition {
  registrations: {
    available: boolean;
    count: number | null;
    origin: 'this_store' | 'global_scope' | 'not_applicable';
  };
  relationships: { available: boolean; count: number | null };
}
export interface CohortSnapshot {
  available: boolean;
  generation: CohortJob | null;
  stale: boolean;
  stale_reason: string | null;
  as_of: string | null;
  expected_as_of: string | null;
  generated_at: string | null;
  period_start: string | null;
  period_end: string | null;
  data: {
    acquisition: CohortAcquisition;
    coverage: Record<(typeof COVERAGE_FIELDS)[number], number>;
    cohorts: CohortRow[];
  } | null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validJobId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid cohort response');
  return value as Record<string, unknown>;
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid cohort count');
  return value;
}
function nullableCount(value: unknown): number | null {
  return value === null ? null : count(value);
}
function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
export function jobStatus(value: unknown): CohortJobStatus {
  if (value === 'queued' || value === 'processing' || value === 'ready' || value === 'failed')
    return value;
  throw new Error('Invalid cohort job state');
}
export function parseJob(value: unknown, field = 'generation_id'): CohortJob {
  const row = record(value);
  if (!validJobId(row[field])) throw new Error('Invalid cohort job');
  return { id: row[field], status: jobStatus(row['status']) };
}
export function parseSnapshot(
  value: unknown,
  audience: 'tenant' | 'vendor' | 'admin',
): CohortSnapshot {
  const row = record(value);
  if (row['report_type'] !== 'customer-cohorts' || typeof row['available'] !== 'boolean')
    throw new Error('Invalid cohort report');
  const generation = row['generation'] == null ? null : parseJob(row['generation'], 'id');
  const base: CohortSnapshot = {
    available: row['available'],
    generation,
    stale: row['stale'] === true,
    stale_reason: text(row['stale_reason']),
    as_of: text(row['as_of']),
    expected_as_of: text(row['expected_as_of']),
    generated_at: text(row['generated_at']),
    period_start: text(row['period_start']),
    period_end: text(row['period_end']),
    data: null,
  };
  if (!base.available) return base;
  if (
    row['definition_version'] !== 1 ||
    !base.as_of ||
    !base.generated_at ||
    !base.expected_as_of ||
    [base.as_of, base.generated_at, base.expected_as_of].some((value) =>
      Number.isNaN(Date.parse(value)),
    ) ||
    !base.period_start ||
    !base.period_end ||
    !/^\d{4}-\d{2}-\d{2}$/.test(base.period_start) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(base.period_end)
  )
    throw new Error('Unsupported cohort definition');
  const data = record(row['data']),
    acquisition = record(data['acquisition']),
    registrations = record(acquisition['registrations']),
    relationships = record(acquisition['relationships']),
    coverage = record(data['coverage']);
  const origin = registrations['origin'];
  const showAcquisition =
    audience !== 'vendor' && (audience !== 'tenant' || origin === 'this_store');
  const safeAcquisition: CohortAcquisition = {
    registrations: {
      available: showAcquisition && registrations['available'] === true,
      count: showAcquisition ? nullableCount(registrations['count']) : null,
      origin:
        showAcquisition && (origin === 'this_store' || origin === 'global_scope')
          ? origin
          : 'not_applicable',
    },
    relationships: {
      available: showAcquisition && relationships['available'] === true,
      count: showAcquisition ? nullableCount(relationships['count']) : null,
    },
  };
  if (!Array.isArray(data['cohorts']) || data['cohorts'].length > 12)
    throw new Error('Invalid cohort rows');
  const cohorts = data['cohorts'].map((value) => {
    const cohort = record(value);
    if (
      !Array.isArray(cohort['cells']) ||
      cohort['cells'].length !== 12 ||
      !/^\d{4}-\d{2}$/.test(String(cohort['month']))
    )
      throw new Error('Invalid cohort cells');
    const seen = new Set<number>();
    const cells = cohort['cells']
      .map((value) => {
        const cell = record(value),
          offset = count(cell['offset']),
          observation = cell['observation'];
        if (
          offset < 1 ||
          offset > 12 ||
          seen.has(offset) ||
          !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(cell['month'])) ||
          !['complete', 'partial', 'future'].includes(String(observation))
        )
          throw new Error('Invalid cohort cell');
        seen.add(offset);
        const rate = cell['rate'];
        if (
          rate !== null &&
          (typeof rate !== 'string' || !/^(?:100\.00|[0-9]{1,2}\.[0-9]{2})$/.test(rate))
        )
          throw new Error('Invalid cohort rate');
        return {
          offset,
          month: String(cell['month']),
          observation,
          buyers: observation === 'future' ? null : nullableCount(cell['buyers']),
          rate: observation === 'complete' ? rate : null,
        } as CohortCell;
      })
      .sort((a, b) => a.offset - b.offset);
    return {
      month: String(cohort['month']),
      buyers: count(cohort['buyers']),
      cohort_complete: cohort['cohort_complete'] === true,
      cells,
    };
  });
  base.data = {
    acquisition: safeAcquisition,
    coverage: Object.fromEntries(
      COVERAGE_FIELDS.map((key) => [
        key,
        audience === 'vendor' && (key === 'unknown_registration' || key === 'unknown_relationships')
          ? 0
          : count(coverage[key]),
      ]),
    ) as Record<(typeof COVERAGE_FIELDS)[number], number>,
    cohorts,
  };
  return base;
}
export function monthQuery(from: string, to: string): CohortQuery | null {
  const pattern = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
  if (!pattern.test(from) || !pattern.test(to)) return null;
  const [fy, fm] = from.split('-').map(Number),
    [ty, tm] = to.split('-').map(Number);
  const span = (ty! - fy!) * 12 + tm! - fm!;
  if (span < 0 || span > 11) return null;
  const leap = ty! % 4 === 0 && (ty! % 100 !== 0 || ty! % 400 === 0),
    days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][tm! - 1];
  return { period: 'monthly', from: from + '-01', to: to + '-' + days };
}
export function defaultMonths(now = new Date()): { from: string; to: string } {
  const index = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const month = (value: number) =>
    `${Math.floor(value / 12)}-${String((value % 12) + 1).padStart(2, '0')}`;
  return { from: month(index - 11), to: month(index) };
}
