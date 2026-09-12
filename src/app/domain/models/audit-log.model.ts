/**
 * Audit logs — `Modules/AuditLog`, index + show + export, read-only.
 *
 * The rows are Spatie activity-log records scoped to the acting tenant, so the
 * shape is the library's: a `log_name`, an `event`, a polymorphic *subject*
 * (what changed) and a polymorphic *causer* (who changed it), plus a
 * `properties` bag that holds the actual before/after values.
 *
 * ⚠️ **The export is JSON, not a file.** `GET /audit-logs/export` answers
 * `AuditLogResource::collection(...)` capped at 10 000 rows — no
 * `Content-Disposition`, no spreadsheet, no job to poll. The client converts
 * to CSV so the button does what it says; see `shared/utils/to-csv.ts`.
 *
 * ⚠️ **Neither actor is resolved.** `subject_type`/`causer_type` are raw
 * fully-qualified PHP class names and only the ids accompany them — no name,
 * no label, no eager-loaded relation. So a row can say *what kind* of thing
 * changed and by *what kind* of actor, never which one by name.
 */

export interface AuditLog {
  /** A string on the wire: `show` takes `int|string`. */
  id: number | string;
  log_name: string | null;
  /** The library's human sentence, e.g. "updated". */
  description: string | null;
  /** `created`, `updated`, `deleted` — free text, not an enum. */
  event: string | null;
  /** Groups the rows written by one transaction. */
  batch_uuid: string | null;
  subject_type: string | null;
  subject_id: number | string | null;
  causer_type: string | null;
  causer_id: number | string | null;
  /** `{attributes: {...}, old: {...}}` in practice, but not guaranteed. */
  properties: Record<string, unknown> | null;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * The two halves Spatie stores in `properties`. Both are optional: a `created`
 * event has no `old`, and a custom log may carry neither.
 */
export interface AuditLogChanges {
  attributes: Record<string, unknown> | null;
  old: Record<string, unknown> | null;
}

export function auditLogChanges(log: AuditLog): AuditLogChanges {
  const properties = log.properties ?? {};

  return {
    attributes: asRecord(properties['attributes']),
    old: asRecord(properties['old']),
  };
}

/**
 * The properties that are neither `attributes` nor `old` — whatever the
 * backend chose to log alongside. Shown as-is rather than dropped, because a
 * custom log's whole content can live here.
 */
export function auditLogExtraProperties(log: AuditLog): Record<string, unknown> | null {
  const properties = log.properties;
  if (!properties) {
    return null;
  }

  const extra = Object.fromEntries(
    Object.entries(properties).filter(([key]) => key !== 'attributes' && key !== 'old'),
  );

  return Object.keys(extra).length > 0 ? extra : null;
}

/**
 * The last segment of a fully-qualified class name, for display.
 *
 * A raw namespace on screen leaks the backend's layout and means nothing to an
 * operator, but the class *name* is the only thing identifying what changed —
 * so the namespace is dropped and the basename kept.
 */
export function classBasename(type: string | null | undefined): string | null {
  if (!type) {
    return null;
  }

  const segments = type.split('\\');
  return segments[segments.length - 1] ?? null;
}

/** A `properties` entry is only usable as a bag when it actually is one. */
function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
