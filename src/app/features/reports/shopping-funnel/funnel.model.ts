export type FunnelJobStatus = 'queued' | 'processing' | 'ready' | 'failed';
export interface FunnelJob {
  id: string;
  status: FunnelJobStatus;
}
export interface FunnelQuery {
  from: string;
  to: string;
}
export const STAGES = [
  'product_viewed',
  'item_added',
  'checkout_submitted',
  'purchase_placed',
  'purchase_funded',
] as const;
export type FunnelStage = (typeof STAGES)[number];
export const COVERAGE_FIELDS = [
  'before_collection_days',
  'expired_entry_days',
  'collection_ended_early_journeys',
  'event_limited_journeys',
  'unknown_linkage_journeys',
  'test_excluded_journeys',
  'provenance_not_established_journeys',
] as const;
export interface FunnelSnapshot {
  available: boolean;
  reason: string | null;
  generation: FunnelJob | null;
  stale: boolean;
  stale_reason: string | null;
  as_of: string | null;
  expected_as_of: string | null;
  generated_at: string | null;
  period_start: string | null;
  period_end: string | null;
  data: null | {
    unit: 'recorded_journeys';
    horizon_hours: 24;
    population: { admitted: number; observed: number; mature: number; provisional: number };
    stages: {
      stage: FunnelStage;
      journeys: number;
      raw_journeys: number;
      missing_prior_journeys: number;
      rate_from_view: string | null;
      rate_from_previous: string | null;
    }[];
    coverage: Record<(typeof COVERAGE_FIELDS)[number], number> & {
      collection_started_at: string | null;
      retained_from: string | null;
      retention_days: 180;
      collection_enabled: boolean;
      complete: boolean;
      reason: string | null;
    };
  };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validJobId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}
function record(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid funnel payload');
  return v as Record<string, unknown>;
}
function count(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0)
    throw Error('Invalid funnel count');
  return v;
}
function timestamp(v: unknown): string | null {
  if (v === null || v === undefined) return null;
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
export function jobStatus(v: unknown): FunnelJobStatus {
  if (v === 'queued' || v === 'processing' || v === 'ready' || v === 'failed') return v;
  throw Error('Invalid job state');
}
export function parseJob(v: unknown, field = 'generation_id'): FunnelJob {
  const r = record(v);
  if (!validJobId(r[field])) throw Error('Invalid job reference');
  return { id: r[field], status: jobStatus(r['status']) };
}
function rate(v: unknown): string | null {
  if (v === null) return null;
  if (typeof v !== 'string' || !/^(?:100\.00|[0-9]{1,2}\.[0-9]{2})$/.test(v))
    throw Error('Invalid funnel rate');
  return v;
}
export function parseSnapshot(v: unknown): FunnelSnapshot {
  const r = record(v);
  if (r['report_type'] !== 'shopping-funnel' || typeof r['available'] !== 'boolean')
    throw Error('Invalid funnel report');
  const result: FunnelSnapshot = {
    available: r['available'],
    reason: typeof r['reason'] === 'string' ? r['reason'] : null,
    generation: r['generation'] == null ? null : parseJob(r['generation'], 'id'),
    stale: r['stale'] === true,
    stale_reason: typeof r['stale_reason'] === 'string' ? r['stale_reason'] : null,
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
    !result.as_of ||
    !result.generated_at ||
    !result.expected_as_of ||
    !date(result.period_start) ||
    !date(result.period_end)
  )
    throw Error('Unsupported funnel definition');
  const data = record(r['data']),
    p = record(data['population']),
    c = record(data['coverage']);
  if (
    data['unit'] !== 'recorded_journeys' ||
    data['horizon_hours'] !== 24 ||
    c['retention_days'] !== 180 ||
    typeof c['complete'] !== 'boolean' ||
    typeof c['collection_enabled'] !== 'boolean'
  )
    throw Error('Unsupported funnel population');
  const population = {
    admitted: count(p['admitted']),
    observed: count(p['observed']),
    mature: count(p['mature']),
    provisional: count(p['provisional']),
  };
  if (!Array.isArray(data['stages']) || data['stages'].length !== 5)
    throw Error('Invalid funnel stages');
  const stageRows = data['stages'].map(record),
    seen = new Set<string>();
  const stages = stageRows
    .map((s) => {
      const stage = s['stage'];
      if (typeof stage !== 'string' || !STAGES.includes(stage as FunnelStage) || seen.has(stage))
        throw Error('Invalid funnel stage');
      seen.add(stage);
      const fromView = rate(s['rate_from_view']),
        fromPrevious = rate(s['rate_from_previous']);
      const final =
        c['complete'] === true &&
        population.provisional === 0 &&
        c['collection_ended_early_journeys'] === 0 &&
        c['event_limited_journeys'] === 0 &&
        c['reason'] !== 'collection_ended_early' &&
        c['reason'] !== 'unknown_linkage' &&
        c['reason'] !== 'event_limit_reached' &&
        c['reason'] == null;
      return {
        stage: stage as FunnelStage,
        journeys: count(s['journeys']),
        raw_journeys: count(s['raw_journeys']),
        missing_prior_journeys: count(s['missing_prior_journeys']),
        rate_from_view: final ? fromView : null,
        rate_from_previous: final ? fromPrevious : null,
      };
    })
    .sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
  for (let index = 0; index < stages.length; index++) {
    const current = stages[index]!;
    if (stages[0]!.journeys === 0) current.rate_from_view = null;
    if (index === 0 || stages[index - 1]!.journeys === 0) current.rate_from_previous = null;
  }
  result.data = {
    unit: 'recorded_journeys',
    horizon_hours: 24,
    population,
    stages,
    coverage: {
      ...(Object.fromEntries(COVERAGE_FIELDS.map((k) => [k, count(c[k])])) as Record<
        (typeof COVERAGE_FIELDS)[number],
        number
      >),
      collection_started_at: timestamp(c['collection_started_at']),
      retained_from: timestamp(c['retained_from']),
      retention_days: 180,
      collection_enabled: c['collection_enabled'] as boolean,
      complete: c['complete'],
      reason: [
        'not_started',
        'before_rollout',
        'outside_retention',
        'no_eligible_participation',
        'collection_ended_early',
        'event_limit_reached',
        'unknown_linkage',
      ].includes(String(c['reason']))
        ? String(c['reason'])
        : c['reason'] == null
          ? null
          : 'unknown',
    },
  };
  return result;
}
export function dayQuery(from: string, to: string): FunnelQuery | null {
  if (!date(from) || !date(to)) return null;
  const span = (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
  if (span < 0 || span > 92) return null;
  return { from, to };
}
export function lastClosedDay(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86400000)
    .toISOString()
    .slice(0, 10);
}
export function defaultDays(now = new Date()): FunnelQuery {
  const end = Date.parse(lastClosedDay(now) + 'T00:00:00Z') - 86400000;
  return {
    from: new Date(end - 29 * 86400000).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
  };
}
