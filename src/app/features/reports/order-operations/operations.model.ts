export type OperationsJobStatus = 'queued' | 'processing' | 'ready' | 'failed';
export interface OperationsJob {
  id: string;
  status: OperationsJobStatus;
}
export interface OperationsQuery {
  from: string;
  to: string;
}
export interface Metric {
  key: string;
  value: number | null;
}
export interface MetricGroup {
  key: string;
  rows: Metric[];
  complete?: boolean;
}
export interface OperationsSection {
  key: string;
  basis: string;
  available: boolean;
  complete: boolean;
  rows: Metric[];
  groups: MetricGroup[];
  percentage: string | null;
  legacyScopeUnknown: boolean;
  reason: 'no_eligible_commitment' | null;
  rollout: string | null;
  samples: {
    key: string;
    sample_count: number;
    p50_seconds: number | null;
    p90_seconds: number | null;
  }[];
}
export interface OperationsSnapshot {
  available: boolean;
  generation: OperationsJob | null;
  stale: boolean;
  as_of: string | null;
  expected_as_of: string | null;
  generated_at: string | null;
  period_start: string | null;
  period_end: string | null;
  sections: OperationsSection[];
}
export const ACTORS = ['vendor', 'tenant', 'platform', 'customer', 'system', 'unknown'] as const;
export const STATES = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refund_requested',
  'refunded',
] as const;
export const UNMONITORED = [
  'first_party_no_commitment',
  'missing_projection',
  'no_policy',
  'no_acceptance',
  'clock_disabled',
  'no_confirmation_evidence',
  'unknown_commitment',
] as const;
export const COUNTS = {
  population: ['orders', 'first_party_orders', 'vendor_orders'],
  cancellation: [
    'cancelled_orders',
    'not_cancelled_as_of',
    'pre_confirmation_orders',
    'post_confirmation_orders',
    'confirmation_order_unknown',
  ],
  cancellation_event_counts: ['count'],
  lifecycle_as_of: ['open', 'terminal', 'unknown'],
  dispatch: [
    'whole_order_dispatched',
    'exact_time',
    'unknown_time',
    'known_not_whole_dispatched',
    'unknown_state',
  ],
  sla: [
    'due_commitments',
    'cancelled_before_due',
    'assessable',
    'on_time',
    'late_dispatched',
    'overdue_without_recorded_dispatch',
    'unknown',
  ],
  coverage: [
    'unknown_population_or_owner',
    'unknown_placement_time',
    'unknown_lifecycle',
    'unknown_dispatch_time',
    'unknown_cancellation_time',
    'unknown_provenance',
    'test_excluded',
    'commitment_missing_projection',
  ],
} as const;
export const BASES = {
  population: 'placed_child_orders',
  cancellation: 'placed_cohort',
  cancellation_event_counts: 'cancellation_occurred_in_period',
  lifecycle_as_of: 'placed_cohort',
  dispatch: 'placed_cohort',
  sla: 'accepted_vendor_commitments_due_in_period',
  coverage: 'independent_source_populations',
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validJobId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}
function record(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid operations payload');
  return v as Record<string, unknown>;
}
function count(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0)
    throw Error('Invalid operations count');
  return v;
}
function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw Error('Missing evidence state');
  return v;
}
function timestamp(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string' || !/(?:Z|[+-]00:00)$/.test(v) || Number.isNaN(Date.parse(v)))
    throw Error('Invalid UTC timestamp');
  return v;
}
function date(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v + 'T00:00:00Z')) &&
    new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v
  );
}
export function jobStatus(v: unknown): OperationsJobStatus {
  if (v === 'queued' || v === 'processing' || v === 'ready' || v === 'failed') return v;
  throw Error('Invalid work status');
}
export function parseJob(v: unknown, field = 'generation_id'): OperationsJob {
  const r = record(v);
  if (!validJobId(r[field])) throw Error('Invalid work reference');
  return { id: r[field], status: jobStatus(r['status']) };
}
function rate(v: unknown): string | null {
  if (v === null) return null;
  if (typeof v !== 'string' || !/^(?:100\.00|[0-9]{1,2}\.[0-9]{2})$/.test(v))
    throw Error('Invalid percentage');
  return v;
}
function sparse(v: unknown, keys: readonly string[]): Metric[] {
  const r = record(v);
  return keys.filter((k) => Object.hasOwn(r, k)).map((key) => ({ key, value: count(r[key]) }));
}
export function parseSnapshot(v: unknown): OperationsSnapshot {
  const r = record(v);
  if (r['report_type'] !== 'order-operations') throw Error('Invalid report');
  const result: OperationsSnapshot = {
    available: bool(r['available']),
    generation: r['generation'] == null ? null : parseJob(r['generation'], 'id'),
    stale: r['stale'] === true,
    as_of: timestamp(r['as_of']),
    expected_as_of: timestamp(r['expected_as_of']),
    generated_at: timestamp(r['generated_at']),
    period_start: typeof r['period_start'] === 'string' ? r['period_start'] : null,
    period_end: typeof r['period_end'] === 'string' ? r['period_end'] : null,
    sections: [],
  };
  if (!result.available) return result;
  if (
    r['definition_version'] !== 1 ||
    !date(result.period_start) ||
    !date(result.period_end) ||
    !result.as_of ||
    !result.expected_as_of ||
    !result.generated_at
  )
    throw Error('Unsupported operations definition');
  const d = record(r['data']);
  const population = record(d['population']);
  for (const key of Object.keys(COUNTS) as (keyof typeof COUNTS)[]) {
    const s = record(d[key]);
    if (key !== 'coverage' && s['basis'] !== BASES[key])
      throw Error('Unsupported population basis');
    if (key === 'cancellation' && s['measurement'] !== 'observed_as_of')
      throw Error('Unsupported cancellation measurement');
    const section: OperationsSection = {
      key,
      basis: BASES[key],
      available: key === 'coverage' ? true : bool(s['available']),
      complete: bool(s['complete']),
      rows: COUNTS[key].map((field) => ({
        key: field,
        value: field === 'first_party_orders' && s[field] === null ? null : count(s[field]),
      })),
      groups: [],
      percentage: null,
      legacyScopeUnknown: false,
      reason: null,
      rollout: null,
      samples: [],
    };
    if (key === 'cancellation' || key === 'cancellation_event_counts') {
      const actors = record(s['actor_counts']);
      section.groups.push({
        key: 'actors',
        rows: ACTORS.map((actor) => ({ key: actor, value: count(actors[actor]) })),
      });
    }
    if (key === 'cancellation') {
      const value = rate(s['observed_share_pct']);
      section.percentage =
        section.available &&
        section.complete &&
        population['complete'] === true &&
        count(population['orders']) > 0
          ? value
          : null;
    }
    if (key === 'lifecycle_as_of')
      section.groups.push({ key: 'states', rows: sparse(s['by_state'], STATES) });
    if (key === 'sla') {
      section.groups.push({
        key: 'unmonitored',
        rows: sparse(s['unmonitored_placed_orders'], UNMONITORED),
      });
      const value = rate(s['on_time_share_pct']);
      section.percentage =
        section.available && section.complete && count(s['assessable']) > 0 ? value : null;
      if (s['reason'] != null && s['reason'] !== 'no_eligible_commitment')
        throw Error('Unsupported SLA reason');
      section.reason = s['reason'] === 'no_eligible_commitment' ? 'no_eligible_commitment' : null;
    }
    if (key === 'dispatch') {
      const latency = record(s['latency']);
      if (latency['duration_rounding'] !== 'floor_to_whole_seconds')
        throw Error('Unsupported duration method');
      for (const sampleKey of ['placement_to_dispatch', 'confirmation_to_dispatch']) {
        const sample = record(latency[sampleKey]);
        if (sample['percentile_method'] !== 'nearest_rank')
          throw Error('Unsupported percentile method');
        const n = count(sample['sample_count']);
        section.samples.push({
          key: sampleKey,
          sample_count: n,
          p50_seconds: sample['p50_seconds'] === null ? null : count(sample['p50_seconds']),
          p90_seconds: sample['p90_seconds'] === null ? null : count(sample['p90_seconds']),
        });
        if (n === 0 && (sample['p50_seconds'] !== null || sample['p90_seconds'] !== null))
          throw Error('Percentile without samples');
      }
    }
    if (key === 'coverage') {
      section.rollout = timestamp(s['source_rollout_at']);
      section.legacyScopeUnknown = bool(s['legacy_commitment_scope_unresolved']);
      const sources = record(s['source_populations']);
      for (const basis of ['placed', 'events', 'due']) {
        const source = record(sources[basis]);
        section.groups.push({
          key: basis,
          complete: bool(source['complete']),
          rows: ['unknown_population_or_owner', 'unknown_placement_time', 'unknown_lifecycle'].map(
            (field) => ({ key: field, value: count(source[field]) }),
          ),
        });
      }
    }
    result.sections.push(section);
  }
  return result;
}
export function dayQuery(from: string, to: string): OperationsQuery | null {
  if (!date(from) || !date(to)) return null;
  const span = (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
  return span < 0 || span > 92 ? null : { from, to };
}
export function lastClosedDay(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86400000)
    .toISOString()
    .slice(0, 10);
}
export function defaultDays(now = new Date()): OperationsQuery {
  const end = Date.parse(lastClosedDay(now) + 'T00:00:00Z');
  return {
    from: new Date(end - 29 * 86400000).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
  };
}
