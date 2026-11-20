import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription, catchError, map } from 'rxjs';

import { readBlobErrorMessage } from '@core/api/blob-envelope';
import { ExportJobService, ExportJobState } from '@core/api/export-job.service';
import { ApiError } from '@core/models/api-error.model';
import { ExportJobDispatch, ExportJobStatusResponse } from '@domain/models/export-job.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { downloadBlob } from '@shared/utils/download-blob';

/**
 * The transport the host supplies; backed by a feature API service
 * (`AdminsApiService`) so this shared control never touches `HttpClient`.
 */
export interface ExportButtonApi {
  /** Starts the export with the CURRENT list filters so the file matches the screen. */
  start(): Observable<ExportJobDispatch | undefined>;
  status(jobId: string): Observable<ExportJobStatusResponse | undefined>;
  download(jobId: string): Observable<Blob>;
}

/**
 * The transport a **synchronous** export needs: one call, one file, no job.
 *
 * C4: the platform ships two export patterns. Six resources queue a job
 * (`202` → poll → download); roughly ten others — the whole Area module among
 * them — stream the file straight out of `GET …/export`. Those cannot be
 * driven through {@link ExportButtonApi} at all: there is no job id to poll and
 * no second endpoint to download from.
 */
export interface SyncExportButtonApi {
  /** Streams the file for the CURRENT list filters. */
  download(): Observable<Blob>;
}

export type ExportButtonSource = ExportButtonApi | SyncExportButtonApi;

/** Where a synchronous export has got to. */
type SyncPhase = 'idle' | 'downloading' | 'empty' | 'failed' | 'cooldown';

/** What one synchronous export attempt produced. */
type SyncOutcome =
  | { kind: 'file'; blob: Blob }
  | { kind: 'empty' | 'failed' | 'cooldown'; message: string; retryAfter?: number };

function isAsyncApi(api: ExportButtonSource): api is ExportButtonApi {
  return 'start' in api;
}

@Component({
  selector: 'app-export-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BidiTranslateComponent, ActionButtonComponent, TranslatePipe],
  template: `
    <span class="export-button">
      @if (mode() === 'sync') {
        @switch (syncPhase()) {
          @case ('downloading') {
            <span class="export-button__status" data-testid="export-status">
              <span class="export-button__spinner" aria-hidden="true"></span>
              {{ 'export.phase.starting' | translate }}
            </span>
          }
          @case ('empty') {
            <!-- Not an error: the filters simply match nothing. The platform's
                 own localized message is shown, so "No cities found" reads the
                 same here as it does in the API. -->
            <span class="export-button__note" data-testid="export-status">
              {{ syncMessage() | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-download-2-line"
              testId="export-start"
              (clicked)="start()"
            >
              {{ 'export.actions.export' | translate }}
            </app-action-button>
          }
          @case ('failed') {
            <span class="export-button__message" role="alert" data-testid="export-status">
              {{ syncMessage() | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-retry"
              (clicked)="start()"
            >
              {{ 'export.actions.retry' | translate }}
            </app-action-button>
          }
          @case ('cooldown') {
            <!-- 429: the server's Retry-After is already read by the
                 interceptor into ApiError.retryAfter. Repeat attempts stay
                 disabled until the countdown reaches zero. -->
            <span
              class="export-button__note"
              role="status"
              aria-live="polite"
              data-testid="export-status"
            >
              {{ 'export.cooldown.message' | translate }}
              <span data-testid="export-cooldown-remaining">
                <app-bidi-translate
                  key="export.cooldown.remaining"
                  [params]="{ seconds: cooldownRemaining() }"
                />
              </span>
            </span>
          }
          @default {
            <app-action-button
              variant="secondary"
              icon="ri-download-2-line"
              testId="export-start"
              (clicked)="start()"
            >
              {{ 'export.actions.export' | translate }}
            </app-action-button>
          }
        }
      } @else if (state(); as jobState) {
        @switch (jobState.phase) {
          @case ('starting') {
            <span class="export-button__status" data-testid="export-status">
              <span class="export-button__spinner" aria-hidden="true"></span>
              {{ 'export.phase.starting' | translate }}
            </span>
          }
          @case ('polling') {
            <span class="export-button__status" data-testid="export-status">
              <span class="export-button__spinner" aria-hidden="true"></span>
              {{ 'export.phase.polling' | translate }} — {{ statusLabel(jobState) | translate }}
            </span>
          }
          @case ('ready') {
            <app-action-button
              variant="secondary"
              icon="ri-download-2-line"
              testId="export-download"
              [disabled]="downloading()"
              (clicked)="download()"
            >
              {{ 'export.actions.download' | translate }}
            </app-action-button>
            @if (allowRestart()) {
              <app-action-button
                variant="secondary"
                testId="export-rerun"
                [disabled]="startDisabled() || downloading()"
                (clicked)="start()"
              >
                {{ 'export.actions.reRun' | translate }}
              </app-action-button>
            }
          }
          @case ('failed') {
            <span class="export-button__message" role="alert" data-testid="export-status">
              {{ failureMessage(jobState) | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-retry"
              [disabled]="startDisabled()"
              (clicked)="start()"
            >
              {{ 'export.actions.retry' | translate }}
            </app-action-button>
          }
          @case ('expired') {
            <!-- EXPIRED must never render a download link: the file is gone and the
                 link would 404. The server's own message is rendered instead. -->
            <span class="export-button__message" role="alert" data-testid="export-status">
              {{ expiredMessage(jobState) | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-retry"
              [disabled]="startDisabled()"
              (clicked)="start()"
            >
              {{ 'export.actions.reRun' | translate }}
            </app-action-button>
          }
          @case ('timeout') {
            <span class="export-button__message" data-testid="export-status">
              {{ 'export.phase.timeout' | translate }}
            </span>
            <app-action-button
              variant="secondary"
              icon="ri-refresh-line"
              testId="export-recheck"
              (clicked)="recheck()"
            >
              {{ 'export.actions.recheck' | translate }}
            </app-action-button>
          }
        }
      } @else {
        <app-action-button
          variant="secondary"
          icon="ri-download-2-line"
          testId="export-start"
          [disabled]="startDisabled()"
          (clicked)="start()"
        >
          {{ 'export.actions.export' | translate }}
        </app-action-button>
      }
    </span>
  `,
  styles: `
    .export-button {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .export-button__status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .export-button__message {
      color: var(--dangerColor);
      font-size: var(--cj-text-md);
    }

    /* Informational, not a failure — an empty filtered export is a legitimate
       result, so it must not read as an error. */
    .export-button__note {
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .export-button__spinner {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      border: 2px solid var(--appBorderColor);
      border-top-color: var(--heraBlueColor);
      border-radius: 50%;
      animation: export-button-spin 0.8s linear infinite;
    }

    :host-context(body.dark-theme) .export-button__spinner {
      border-color: var(--appBorderColor);
    }

    @keyframes export-button-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .export-button__spinner {
        animation: none;
        border-top-color: var(--heraBlueColor);
        opacity: 0.7;
      }
    }
  `,
})
export class ExportButtonComponent {
  private readonly exportJobService = inject(ExportJobService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private subscription: Subscription | undefined;

  readonly api = input.required<ExportButtonSource>();
  readonly startDisabled = input(false);
  readonly allowRestart = input(false);
  /**
   * Which export pattern this resource uses (C4). `async` is the default so
   * every already-wired list keeps its behaviour unchanged.
   */
  readonly mode = input<'async' | 'sync'>('async');
  /** Download filename prefix; the job id and the {@link fileExtension} are appended. */
  readonly filenamePrefix = input('export');
  /**
   * Extension of the saved file. The platform export jobs write workbooks, so
   * `xlsx` is the default; Loyalty streams CSV and says so here.
   */
  readonly fileExtension = input<'xlsx' | 'csv'>('xlsx');
  /**
   * Job Center label id (it would key `jobs.resources.*`, but no Job Center
   * screen exists here — see `JobRegistryService`). Optional and additive:
   * omitting it falls back to {@link filenamePrefix}, so every already-wired
   * list registers under a sensible name without being touched. Registration
   * has no effect on the export itself.
   */
  readonly resourceKey = input<string | null>(null);

  readonly state = signal<ExportJobState | null>(null);
  readonly downloading = signal(false);
  readonly syncPhase = signal<SyncPhase>('idle');
  readonly syncMessage = signal('errors.generic');
  /** Whole seconds left on a 429 cooldown, or 0 when none is running. */
  readonly cooldownRemaining = signal(0);

  private cooldownTimer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.subscription?.unsubscribe();
      this.clearCooldownTimer();
    });
  }

  start(): void {
    if (this.startDisabled() || this.downloading()) return;

    const api = this.api();

    if (this.mode() === 'sync' || !isAsyncApi(api)) {
      this.startSync(api as SyncExportButtonApi);
      return;
    }

    this.run(
      this.exportJobService.startAndPoll(
        () => api.start(),
        (jobId) => this.asyncApi().status(jobId),
        { destroyRef: this.destroyRef, register: this.registration() },
      ),
    );
  }

  recheck(): void {
    const jobId = this.state()?.jobId;
    if (!jobId) {
      this.start();
      return;
    }

    this.run(
      this.exportJobService.pollStatus(jobId, (id) => this.asyncApi().status(id), {
        destroyRef: this.destroyRef,
        register: this.registration(),
      }),
    );
  }

  /** The Job Center registration for this button; label falls back to the filename prefix. */
  private registration(): { resourceKey: string; kind: 'export' } {
    return { resourceKey: this.resourceKey() ?? this.filenamePrefix(), kind: 'export' };
  }

  download(): void {
    const jobId = this.state()?.jobId;
    if (!jobId || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.asyncApi()
      .download(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          this.saveBlob(blob, `${this.filenamePrefix()}_${jobId}.${this.fileExtension()}`);
        },
        error: (error: ApiError) => {
          this.downloading.set(false);
          // A failed download (missing, unowned, unfinished, expired) falls back to
          // the expired treatment: message plus re-run, never a retried dead link.
          this.state.set({
            phase: 'expired',
            jobId,
            message: error.message || 'export.phase.expired',
            error,
          });
        },
      });
  }

  statusLabel(jobState: ExportJobState): string {
    return `export.status.${jobState.status ?? 'QUEUED'}`;
  }

  /** The server's own localized message; only a 429 is replaced with a cooldown hint. */
  failureMessage(jobState: ExportJobState): string {
    if (jobState.error?.statusCode === 429) {
      return 'export.cooldown.message';
    }
    return jobState.message ?? 'errors.generic';
  }

  expiredMessage(jobState: ExportJobState): string {
    return jobState.message ?? 'export.phase.expired';
  }

  /**
   * One request, one file. There is no job to poll, so success saves the blob
   * immediately.
   *
   * The failure path is the interesting half. The request asked for a blob, so
   * the platform's `{success:false, message}` envelope for an empty filtered
   * set arrives as an undecoded `Blob` with HTTP 400 — never as a parsed body.
   * It is read back as text and rendered as an **informational** state: nothing
   * went wrong, the filters simply matched nothing. Any other status is a real
   * failure and offers a retry.
   */
  private startSync(api: SyncExportButtonApi): void {
    if (this.syncPhase() === 'downloading' || this.syncPhase() === 'cooldown') {
      return;
    }

    this.subscription?.unsubscribe();
    this.syncPhase.set('downloading');

    this.subscription = api
      .download()
      .pipe(
        map((blob): SyncOutcome => ({ kind: 'file', blob })),
        // Resolving the blob body is part of handling the failure, not a second
        // subscription: catchError swaps the failed stream for the parsed
        // message so there is exactly one subscriber.
        catchError((error: ApiError) =>
          readBlobErrorMessage(error).pipe(
            map((parsed): SyncOutcome => {
              // A throttled export is neither empty nor broken: the server's
              // Retry-After (already read by the interceptor) drives a real
              // cooldown that blocks repeat attempts.
              if (error.statusCode === 429) {
                return {
                  kind: 'cooldown',
                  message: parsed ?? 'export.cooldown.message',
                  retryAfter: error.retryAfter ?? 60,
                };
              }
              const emptyResult = error.statusCode === 400;
              return {
                kind: emptyResult ? 'empty' : 'failed',
                message:
                  parsed ??
                  (emptyResult ? 'export.empty.message' : error.message || 'errors.generic'),
              };
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => {
        if (outcome.kind === 'file') {
          this.syncPhase.set('idle');
          this.saveBlob(outcome.blob, `${this.filenamePrefix()}.${this.fileExtension()}`);
          return;
        }

        if (outcome.kind === 'cooldown') {
          this.syncMessage.set(outcome.message);
          this.syncPhase.set('cooldown');
          this.startCooldown(outcome.retryAfter ?? 60);
          return;
        }

        this.syncMessage.set(outcome.message);
        this.syncPhase.set(outcome.kind);
      });
  }

  /** Countdown that re-enables the export exactly when the cooldown ends. */
  private startCooldown(seconds: number): void {
    this.clearCooldownTimer();
    this.cooldownRemaining.set(Math.max(1, Math.ceil(seconds)));

    this.cooldownTimer = setInterval(() => {
      const next = this.cooldownRemaining() - 1;
      if (next <= 0) {
        this.clearCooldownTimer();
        this.cooldownRemaining.set(0);
        this.syncPhase.set('idle');
        return;
      }
      this.cooldownRemaining.set(next);
    }, 1000);
  }

  private clearCooldownTimer(): void {
    if (this.cooldownTimer !== undefined) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = undefined;
    }
  }

  /**
   * Narrows the source for the async path. Reached only when `mode` is
   * `async`, which the template and {@link start} both enforce before any
   * job-shaped call is made.
   */
  private asyncApi(): ExportButtonApi {
    const api = this.api();
    if (!isAsyncApi(api)) {
      throw new Error('export-button: a job-based call was made against a synchronous export API.');
    }
    return api;
  }

  private saveBlob(blob: Blob, filename: string): void {
    downloadBlob(blob, filename, this.document);
  }

  private run(states: Observable<ExportJobState>): void {
    this.subscription?.unsubscribe();
    this.subscription = states
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => this.state.set(state));
  }
}
