import { Injectable, Signal, computed, signal } from '@angular/core';

import { ExportJobPhase, ExportJobStatus } from '@domain/models/export-job.model';

/**
 * Session-scoped registry of async export/import jobs.
 *
 * **The backend exposes no jobs-list endpoint.** There is no
 * `GET /export-jobs`, no per-admin job history, and no way to enumerate the
 * cache keys the report exporter writes (`reports:export:{uuid}` — see
 * `Modules/Reports/App/Services/ReportService::cacheKey`). A job id is only
 * ever known to the tab that dispatched it. So this registry accumulates what
 * *this browser session* dispatched or polled, and nothing else: it is a live
 * activity view, not a history. Reloading the page empties it, and that
 * limitation is stated in the Job Center UI rather than hidden.
 *
 * **No Job Center screen exists on this surface.** No tenant route exposes job
 * status across features — each async export polls its own module — so the
 * screen was deliberately not ported (see
 * `tenant-dashboard-frontend-documentation/features/README.md`) and the
 * `jobs.*` i18n namespace it would have needed was dropped with it. The
 * registry still runs: it is what `backgroundPollContext()` reports into, and
 * it is here so a Job Center can be added without re-plumbing every export.
 * A `resourceKey` is therefore an opaque label id today, not a live i18n key.
 *
 * Deliberately **in-memory**: persisting job ids to `localStorage` would
 * outlive the token they were issued under and resurrect dead ids after the
 * 24-hour expiry, producing a screen full of "expired" rows on every login.
 *
 * Entries are a **discriminated union** on `kind`. The two standard kinds keep
 * the §6.5-A uppercase `QUEUED|PROCESSING|COMPLETED|FAILED|EXPIRED` lifecycle;
 * `report-export` keeps the Reports module's own lowercase
 * `queued|processing|ready|failed` strings and its JSON download URL. The two
 * are never coerced into one another — see `reports.md` "Export lifecycle".
 */

/** Report-module export status. Lowercase plain strings, **not** {@link ExportJobStatus}. */
export type ReportExportStatus = 'queued' | 'processing' | 'ready' | 'failed';

/**
 * UI phase for a report export. `expired` has no wire status: the status route
 * 404s once the cache key is gone (or when another admin owns the id), so
 * expiry is inferred, never reported.
 */
export type ReportExportPhase = 'starting' | 'polling' | 'ready' | 'failed' | 'expired' | 'timeout';

export type JobRegistryKind = 'export' | 'import' | 'report-export';

/** What the Job Center may offer for a given entry. */
export type JobRegistryAction = 'download' | 'recheck' | 're-run';

interface JobRegistryEntryBase {
  /** Stable row identity: a job id can repeat across kinds, `jobId` alone cannot key the list. */
  readonly id: string;
  readonly jobId: string;
  /** i18n key suffix under `jobs.resources.*` — e.g. `admins`, `reports.revenue`. */
  readonly resourceKey: string;
  readonly requestedAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  /** Server-supplied or i18n-key failure text; never a fabricated sentence. */
  readonly message?: string;
}

/** An Admins/Users/Tenants/… async export, or an import validation job. */
export interface StandardJobEntry extends JobRegistryEntryBase {
  readonly kind: 'export' | 'import';
  readonly status?: ExportJobStatus;
  readonly phase: ExportJobPhase;
}

/** A `POST /reports/{type}/export` job. */
export interface ReportJobEntry extends JobRegistryEntryBase {
  readonly kind: 'report-export';
  readonly status?: ReportExportStatus;
  readonly phase: ReportExportPhase;
  /** Absolute URL to a **JSON** file; fetched with the bearer token, never linked. */
  readonly downloadUrl?: string;
  readonly expiresAt?: string;
}

export type JobRegistryEntry = StandardJobEntry | ReportJobEntry;

export interface StandardJobRecord {
  jobId: string;
  resourceKey: string;
  kind: 'export' | 'import';
  phase: ExportJobPhase;
  status?: ExportJobStatus;
  message?: string;
}

export interface ReportJobRecord {
  jobId: string;
  resourceKey: string;
  phase: ReportExportPhase;
  status?: ReportExportStatus;
  downloadUrl?: string;
  expiresAt?: string;
  message?: string;
}

/** Phases that mean the job stopped moving. */
const TERMINAL_PHASES: ReadonlySet<string> = new Set(['ready', 'failed', 'expired', 'timeout']);

@Injectable({ providedIn: 'root' })
export class JobRegistryService {
  private readonly store = signal<readonly JobRegistryEntry[]>([]);

  /** Newest first — the row a user just dispatched must never be below the fold. */
  readonly entries: Signal<readonly JobRegistryEntry[]> = computed(() =>
    [...this.store()].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
  );

  readonly activeCount = computed(
    () => this.store().filter((entry) => !TERMINAL_PHASES.has(entry.phase)).length,
  );

  /** Records or updates a standard (§6.5-A) export/import job. */
  recordStandard(record: StandardJobRecord): void {
    const id = `${record.kind}:${record.jobId}`;
    this.upsert(id, (existing) => ({
      ...this.base(id, record.jobId, record.resourceKey, existing, record.phase),
      kind: record.kind,
      status: record.status ?? (existing as StandardJobEntry | undefined)?.status,
      phase: record.phase,
      message: record.message ?? existing?.message,
    }));
  }

  /** Records or updates a Reports-module export job, in its own shape. */
  recordReportExport(record: ReportJobRecord): void {
    const id = `report-export:${record.jobId}`;
    this.upsert(id, (existing) => {
      const previous = existing as ReportJobEntry | undefined;
      return {
        ...this.base(id, record.jobId, record.resourceKey, existing, record.phase),
        kind: 'report-export',
        status: record.status ?? previous?.status,
        phase: record.phase,
        downloadUrl: record.downloadUrl ?? previous?.downloadUrl,
        expiresAt: record.expiresAt ?? previous?.expiresAt,
        message: record.message ?? existing?.message,
      };
    });
  }

  /**
   * Actions the Job Center may render. Kept here rather than in the template so
   * the "expired never offers a download" rule is stated once: a dead link is
   * worse than no link.
   */
  actionsFor(entry: JobRegistryEntry): readonly JobRegistryAction[] {
    switch (entry.phase) {
      case 'ready':
        return entry.kind === 'import' ? ['re-run'] : ['download', 're-run'];
      case 'expired':
      case 'failed':
        return ['re-run'];
      case 'timeout':
        return ['recheck', 're-run'];
      default:
        return ['recheck'];
    }
  }

  remove(id: string): void {
    this.store.update((entries) => entries.filter((entry) => entry.id !== id));
  }

  /** Drops terminal rows only; a job still polling keeps its place. */
  clearFinished(): void {
    this.store.update((entries) => entries.filter((entry) => !TERMINAL_PHASES.has(entry.phase)));
  }

  clear(): void {
    this.store.set([]);
  }

  private base(
    id: string,
    jobId: string,
    resourceKey: string,
    existing: JobRegistryEntry | undefined,
    phase: string,
  ): JobRegistryEntryBase {
    const now = new Date().toISOString();
    return {
      id,
      jobId,
      resourceKey,
      requestedAt: existing?.requestedAt ?? now,
      updatedAt: now,
      completedAt: TERMINAL_PHASES.has(phase) ? (existing?.completedAt ?? now) : null,
    };
  }

  private upsert(
    id: string,
    build: (existing: JobRegistryEntry | undefined) => JobRegistryEntry,
  ): void {
    this.store.update((entries) => {
      const index = entries.findIndex((entry) => entry.id === id);
      const next = build(index === -1 ? undefined : entries[index]);
      if (index === -1) {
        return [...entries, next];
      }
      const copy = [...entries];
      copy[index] = next;
      return copy;
    });
  }
}
