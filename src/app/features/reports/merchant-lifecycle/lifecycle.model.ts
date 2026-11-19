export type LifecycleAudience = 'admin' | 'tenant' | 'vendor';
export type LifecycleJobStatus = 'queued' | 'processing' | 'ready' | 'failed';
export interface LifecycleJob {
  id: string;
  status: LifecycleJobStatus;
}
export interface LifecycleQuery {
  from_month: string;
  to_month: string;
}
export const MILESTONES = [
  'owner_access',
  'eligible_offer',
  'funded_purchase',
  'complete_dispatch',
  'complete_delivery',
  'reconciled_statement',
] as const;
export const EPISODES = ['renewal_gap', 'initial_payment_failure', 'paid_unprovisioned'] as const;
export const BILLING_EVENTS = [
  'opened',
  'payment_failed',
  'payment_recovered',
  'service_restored',
  'term_applied',
  'resolved_no_charge',
  'voided',
  'intentional_cancel',
] as const;
export const SOURCE_NAMES = [
  'businesses',
  'workspaces',
  'applications',
  'billing_episodes',
  'billing_events',
  'offers',
  'commerce',
  'statements',
] as const;
export const VENDOR_SOURCES = ['workspaces', 'offers', 'commerce', 'statements'] as const;
export const APPLICATION_FIELDS = [
  'submitted',
  'provisioned',
  'rejected',
  'open',
  'unknown',
] as const;
export const EPISODE_FIELDS = [
  'opened',
  'payment_recovered',
  'service_restored',
  'resolved_without_capture',
  'open',
  'terminal',
  'unknown',
] as const;
export const COVERAGE_FIELDS = [
  'unknown_baselines',
  'unknown_time',
  'unknown_provenance',
  'test_excluded',
] as const;
export const OFFSETS = Array.from({ length: 12 }, (_, index) => index);
export interface Applicable {
  applicable: boolean;
  complete: boolean;
}
export interface LifecyclePopulation extends Applicable {
  count: number | null;
  cohorts: { month: string; count: number; complete: boolean }[];
}
export interface Milestone {
  key: (typeof MILESTONES)[number];
  observed: number;
  not_observed: number;
  unknown: number;
  not_applicable: number;
  proven_first: number;
  complete: boolean;
  latency: {
    sample_count: number;
    percentile_method: 'nearest_rank';
    duration_rounding: 'floor_to_whole_seconds';
    p50_seconds: number | null;
    p90_seconds: number | null;
  };
}
export interface ActivationGroup extends Applicable {
  population: number | null;
  milestones: Milestone[];
}
export interface RetentionCell {
  offset: number;
  month: string;
  observation: 'complete' | 'partial' | 'future';
  active: number | null;
  repeat_active: number | null;
  complete: boolean;
  activity_share_pct: string | null;
  repeat_retention_pct: string | null;
}
export interface RetentionCohort {
  month: string;
  merchants: number;
  month_zero_active: number;
  complete: boolean;
  cells: RetentionCell[];
}
export interface RetentionGroup extends Applicable {
  cohorts: RetentionCohort[];
}
export interface SourceCoverage {
  key: (typeof SOURCE_NAMES)[number];
  complete: boolean;
  source_rollout_at: string | null;
  legacy_scope_unresolved: boolean;
  unknown_baseline: number;
  unknown_time: number;
  unknown_provenance: number;
  reason: null | 'source_incomplete' | 'unknown';
}
export interface LifecycleData {
  applications: Applicable & Record<(typeof APPLICATION_FIELDS)[number], number | null>;
  businesses: LifecyclePopulation;
  workspaces: LifecyclePopulation;
  activation: { businesses: ActivationGroup; workspaces: ActivationGroup };
  commercial_retention: { businesses: RetentionGroup; workspaces: RetentionGroup };
  billing_recovery: Applicable & {
    episodes: ({ key: (typeof EPISODES)[number]; complete: boolean } & Record<
      (typeof EPISODE_FIELDS)[number],
      number
    >)[];
    event_counts: { key: (typeof BILLING_EVENTS)[number]; count: number }[];
  };
  coverage: Record<(typeof COVERAGE_FIELDS)[number], number> & {
    complete: boolean;
    sources: SourceCoverage[];
  };
}
export interface LifecycleSnapshot {
  available: boolean;
  generation: LifecycleJob | null;
  stale: boolean;
  as_of: string | null;
  expected_as_of: string | null;
  generated_at: string | null;
  period_start: string | null;
  period_end: string | null;
  data: LifecycleData | null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validJobId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Invalid lifecycle dictionary');
  return value as Record<string, unknown>;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw Error('Invalid lifecycle list');
  return value;
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw Error('Invalid lifecycle count');
  return value;
}
function nullableCount(value: unknown): number | null {
  return value === null ? null : count(value);
}
function bool(value: unknown): boolean {
  if (typeof value !== 'boolean') throw Error('Missing lifecycle evidence flag');
  return value;
}
function timestamp(value: unknown): string | null {
  if (value == null) return null;
  if (
    typeof value !== 'string' ||
    !/(?:Z|[+-]00:00)$/.test(value) ||
    Number.isNaN(Date.parse(value))
  )
    throw Error('Invalid lifecycle UTC timestamp');
  return value;
}
function calendarDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value
  );
}
export function validMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
function monthIndex(value: string): number {
  return Number(value.slice(0, 4)) * 12 + Number(value.slice(5)) - 1;
}
function monthAt(index: number): string {
  return (
    String(Math.floor(index / 12)).padStart(4, '0') +
    '-' +
    String((index % 12) + 1).padStart(2, '0')
  );
}
export function monthQuery(from: string, to: string): LifecycleQuery | null {
  if (!validMonth(from) || !validMonth(to)) return null;
  const span = monthIndex(to) - monthIndex(from);
  return span < 0 || span > 11 ? null : { from_month: from, to_month: to };
}
export function latestMonth(now = new Date()): string {
  return now.getUTCFullYear() + '-' + String(now.getUTCMonth() + 1).padStart(2, '0');
}
export function defaultMonths(now = new Date()): LifecycleQuery {
  const end = latestMonth(now);
  return { from_month: monthAt(monthIndex(end) - 11), to_month: end };
}
export function jobStatus(value: unknown): LifecycleJobStatus {
  if (value === 'queued' || value === 'processing' || value === 'ready' || value === 'failed')
    return value;
  throw Error('Invalid lifecycle work status');
}
export function parseJob(value: unknown, field = 'generation_id'): LifecycleJob {
  const r = record(value);
  if (!validJobId(r[field])) throw Error('Invalid lifecycle work reference');
  return { id: r[field], status: jobStatus(r['status']) };
}
function rate(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^(?:100\.00|[0-9]{1,2}\.[0-9]{2})$/.test(value))
    throw Error('Invalid lifecycle percentage');
  return value;
}
function applicable(value: Record<string, unknown>): Applicable {
  return { applicable: bool(value['applicable']), complete: bool(value['complete']) };
}
function privateCount(value: unknown, enabled: boolean): number | null {
  if (!enabled) {
    if (value !== null) throw Error('Inapplicable population must not expose counts');
    return null;
  }
  return count(value);
}
function noPrivateMap(value: Record<string, unknown>): void {
  if (Object.keys(value).length) throw Error('Inapplicable population must not expose rows');
}
function population(value: unknown, basis: string): LifecyclePopulation {
  const r = record(value),
    a = applicable(r);
  if (r['basis'] !== basis) throw Error('Unsupported lifecycle population');
  const rows = list(r['cohorts']);
  if (rows.length > 12) throw Error('Unbounded inception cohorts');
  if (!a.applicable && rows.length) throw Error('Inapplicable cohort exposure');
  const seen = new Set<string>();
  return {
    ...a,
    count: privateCount(r['count'], a.applicable),
    cohorts: rows.map((value) => {
      const row = record(value);
      if (!validMonth(row['month']) || seen.has(row['month']))
        throw Error('Invalid inception month');
      seen.add(row['month']);
      return { month: row['month'], count: count(row['count']), complete: bool(row['complete']) };
    }),
  };
}
function activation(value: unknown): ActivationGroup {
  const r = record(value),
    a = applicable(r),
    m = record(r['milestones']);
  const population = privateCount(r['population'], a.applicable);
  if (!a.applicable) {
    noPrivateMap(m);
    return { ...a, population, milestones: [] };
  }
  return {
    ...a,
    population,
    milestones: MILESTONES.map((key) => {
      const v = record(m[key]),
        l = record(v['latency']);
      if (
        l['percentile_method'] !== 'nearest_rank' ||
        l['duration_rounding'] !== 'floor_to_whole_seconds'
      )
        throw Error('Unsupported lifecycle duration method');
      const n = count(l['sample_count']),
        p50 = nullableCount(l['p50_seconds']),
        p90 = nullableCount(l['p90_seconds']);
      if (n === 0 && (p50 !== null || p90 !== null))
        throw Error('Latency without supported samples');
      return {
        key,
        observed: count(v['observed']),
        not_observed: count(v['not_observed']),
        unknown: count(v['unknown']),
        not_applicable: count(v['not_applicable']),
        proven_first: count(v['proven_first']),
        complete: bool(v['complete']),
        latency: {
          sample_count: n,
          percentile_method: 'nearest_rank',
          duration_rounding: 'floor_to_whole_seconds',
          p50_seconds: p50,
          p90_seconds: p90,
        },
      };
    }),
  };
}
function retention(value: unknown): RetentionGroup {
  const r = record(value),
    a = applicable(r);
  if (r['basis'] !== 'inception_month' || r['offset_months'] !== 12)
    throw Error('Unsupported lifecycle retention basis');
  const rows = list(r['cohorts']);
  if (rows.length > 12 || (!a.applicable && rows.length))
    throw Error('Invalid retention population');
  const seen = new Set<string>();
  return {
    ...a,
    cohorts: rows.map((value) => {
      const row = record(value);
      if (!validMonth(row['month']) || seen.has(row['month']))
        throw Error('Invalid retention inception');
      seen.add(row['month']);
      const month = row['month'],
        merchants = count(row['merchants']),
        baseline = count(row['month_zero_active']),
        complete = bool(row['complete']),
        cells = list(row['cells']);
      if (cells.length !== 12) throw Error('Expected twelve lifecycle offsets');
      const offsets = new Set<number>();
      return {
        month,
        merchants,
        month_zero_active: baseline,
        complete,
        cells: cells
          .map((value): RetentionCell => {
            const c = record(value),
              offset = count(c['offset']);
            if (
              offset > 11 ||
              offsets.has(offset) ||
              c['month'] !== monthAt(monthIndex(month) + offset)
            )
              throw Error('Invalid lifecycle offset month');
            offsets.add(offset);
            const observation = c['observation'];
            if (observation !== 'complete' && observation !== 'partial' && observation !== 'future')
              throw Error('Unsupported retention observation');
            const active = nullableCount(c['active']),
              repeat = nullableCount(c['repeat_active']),
              cellComplete = bool(c['complete']);
            if (observation === 'future' && (active !== null || repeat !== null))
              throw Error('Future activity cannot be observed zero');
            const share = rate(c['activity_share_pct']),
              retained = rate(c['repeat_retention_pct']),
              final = complete && cellComplete && observation === 'complete';
            return {
              offset,
              month: String(c['month']),
              observation,
              active,
              repeat_active: repeat,
              complete: cellComplete,
              activity_share_pct: final && merchants > 0 ? share : null,
              repeat_retention_pct: final && baseline > 0 ? retained : null,
            };
          })
          .sort((a, b) => a.offset - b.offset),
      };
    }),
  };
}
export function parseSnapshot(
  value: unknown,
  audience: LifecycleAudience = 'tenant',
): LifecycleSnapshot {
  const r = record(value);
  if (r['report_type'] !== 'merchant-lifecycle') throw Error('Invalid lifecycle report');
  const result: LifecycleSnapshot = {
    available: bool(r['available']),
    generation: r['generation'] == null ? null : parseJob(r['generation'], 'id'),
    stale: r['stale'] === true,
    as_of: timestamp(r['as_of']),
    expected_as_of: timestamp(r['expected_as_of']),
    generated_at: timestamp(r['generated_at']),
    period_start: typeof r['period_start'] === 'string' ? r['period_start'] : null,
    period_end: typeof r['period_end'] === 'string' ? r['period_end'] : null,
    data: null,
  };
  if (!result.available) return result;
  if (
    r['definition_version'] !== 1 ||
    !calendarDate(result.period_start) ||
    !calendarDate(result.period_end) ||
    !result.as_of ||
    !result.expected_as_of ||
    !result.generated_at
  )
    throw Error('Unsupported lifecycle definition');
  const d = record(r['data']),
    app = record(d['applications']),
    aa = applicable(app);
  if (app['basis'] !== 'submitted_application') throw Error('Unsupported application population');
  const applications = {
    ...aa,
    ...Object.fromEntries(
      APPLICATION_FIELDS.map((key) => [key, privateCount(app[key], aa.applicable)]),
    ),
  } as LifecycleData['applications'];
  const businesses = population(d['businesses'], 'provisioned_tenant'),
    workspaces = population(d['workspaces'], 'first_approved_workspace');
  const act = record(d['activation']),
    ret = record(d['commercial_retention']);
  const groups = {
      businesses: activation(act['businesses']),
      workspaces: activation(act['workspaces']),
    },
    retained = {
      businesses: retention(ret['businesses']),
      workspaces: retention(ret['workspaces']),
    };
  const b = record(d['billing_recovery']),
    ba = applicable(b),
    e = record(b['episodes']),
    events = record(b['event_counts']);
  if (b['basis'] !== 'episode_opened_in_period')
    throw Error('Unsupported billing recovery population');
  if (!ba.applicable) {
    noPrivateMap(e);
    noPrivateMap(events);
  }
  const episodes = ba.applicable
    ? EPISODES.map((key) => {
        const row = record(e[key]);
        return {
          key,
          complete: bool(row['complete']),
          ...Object.fromEntries(EPISODE_FIELDS.map((field) => [field, count(row[field])])),
        } as LifecycleData['billing_recovery']['episodes'][number];
      })
    : [];
  const eventCounts = ba.applicable
    ? BILLING_EVENTS.map((key) => ({ key, count: count(events[key]) }))
    : [];
  const c = record(d['coverage']),
    sources = record(c['sources']);
  if (audience === 'vendor') {
    if (
      applications.applicable ||
      businesses.applicable ||
      groups.businesses.applicable ||
      retained.businesses.applicable ||
      ba.applicable
    )
      throw Error('Vendor report exposed tenant business population');
    if (
      SOURCE_NAMES.some(
        (key) =>
          !VENDOR_SOURCES.includes(key as (typeof VENDOR_SOURCES)[number]) &&
          Object.hasOwn(sources, key),
      )
    )
      throw Error('Vendor report exposed private coverage diagnostics');
  }
  const coverage = {
    complete: bool(c['complete']),
    ...Object.fromEntries(COVERAGE_FIELDS.map((key) => [key, count(c[key])])),
    sources: SOURCE_NAMES.filter((key) => Object.hasOwn(sources, key)).map((key) => {
      const row = record(sources[key]);
      if (row['reason'] != null && typeof row['reason'] !== 'string')
        throw Error('Invalid source coverage reason');
      return {
        key,
        complete: bool(row['complete']),
        source_rollout_at: timestamp(row['source_rollout_at']),
        legacy_scope_unresolved: bool(row['legacy_scope_unresolved']),
        unknown_baseline: count(row['unknown_baseline']),
        unknown_time: count(row['unknown_time']),
        unknown_provenance: count(row['unknown_provenance']),
        reason:
          row['reason'] == null
            ? null
            : row['reason'] === 'source_incomplete'
              ? 'source_incomplete'
              : 'unknown',
      } as SourceCoverage;
    }),
  } as LifecycleData['coverage'];
  result.data = {
    applications,
    businesses,
    workspaces,
    activation: groups,
    commercial_retention: retained,
    billing_recovery: { ...ba, episodes, event_counts: eventCounts },
    coverage,
  };
  return result;
}
