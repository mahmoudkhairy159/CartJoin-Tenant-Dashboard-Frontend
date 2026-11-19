import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  TimeoutError,
  catchError,
  concat,
  defer,
  exhaustMap,
  map,
  of,
  switchMap,
  take,
  takeWhile,
  tap,
  timeout,
  timer,
} from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import {
  ExportJobDispatch,
  ExportJobPhase,
  ExportJobStatus,
  ExportJobStatusResponse,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';
import { JobRegistryService } from './job-registry.service';

export const EXPORT_JOB_POLL_INTERVAL_MS = 3_000;
export const EXPORT_JOB_MAX_POLLS = 40;
const EXPORT_JOB_STATUS_TIMEOUT_MS = 30_000;

export interface ExportJobPollOptions {
  destroyRef?: DestroyRef;
  intervalMs?: number;
  maxPolls?: number;
  /**
   * Opt-in Job Center registration. Additive and entirely optional: when it is
   * absent nothing is recorded and the state machine below is byte-for-byte the
   * one that shipped with the six async-export resources.
   *
   * `resourceKey` is a label id — it *would* be an i18n key suffix under
   * `jobs.resources.*`, but no Job Center screen exists here, so nothing
   * renders it. See `JobRegistryService`.
   */
  register?: { resourceKey: string; kind: 'export' | 'import' };
}

export interface ExportJobState {
  phase: ExportJobPhase;
  jobId?: string;
  status?: ExportJobStatus;
  dispatch?: ExportJobDispatch | ImportPreviewDispatch;
  response?: ExportJobStatusResponse;
  pollCount?: number;
  message?: string;
  error?: ApiError;
}

type StatusRequest = (jobId: string) => Observable<ExportJobStatusResponse | undefined>;
type DispatchRequest = () => Observable<ExportJobDispatch | ImportPreviewDispatch | undefined>;

@Injectable({ providedIn: 'root' })
export class ExportJobService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly registry = inject(JobRegistryService);

  startAndPoll(
    startRequest: DispatchRequest,
    statusRequest: StatusRequest,
    options: ExportJobPollOptions = {},
  ): Observable<ExportJobState> {
    return concat(
      of({ phase: 'starting' } satisfies ExportJobState),
      defer(startRequest).pipe(
        switchMap((dispatch) => {
          if (!dispatch) {
            return of({ phase: 'failed', message: 'errors.generic' } satisfies ExportJobState);
          }

          return concat(
            of({
              phase: 'polling',
              jobId: dispatch.job_id,
              status: dispatch.status,
              dispatch,
              pollCount: 0,
            } satisfies ExportJobState),
            this.pollStatus(dispatch.job_id, statusRequest, options),
          );
        }),
        catchError((error: unknown) => of(this.toErrorState(error))),
      ),
    ).pipe(this.registerInto(options), takeUntilDestroyed(options.destroyRef ?? this.destroyRef));
  }

  pollStatus(
    jobId: string,
    statusRequest: StatusRequest,
    options: ExportJobPollOptions = {},
  ): Observable<ExportJobState> {
    const intervalMs = options.intervalMs ?? EXPORT_JOB_POLL_INTERVAL_MS;
    const maxPolls = options.maxPolls ?? EXPORT_JOB_MAX_POLLS;

    return timer(0, intervalMs).pipe(
      exhaustMap((_, index) =>
        statusRequest(jobId).pipe(
          timeout({ first: EXPORT_JOB_STATUS_TIMEOUT_MS }),
          map((response) => this.toStatusState(jobId, response, index + 1, maxPolls)),
          catchError((error: unknown) => of(this.toErrorState(error, jobId, index + 1))),
        ),
      ),
      take(maxPolls),
      takeWhile((state) => state.phase === 'polling', true),
      this.registerInto(options),
      takeUntilDestroyed(options.destroyRef ?? this.destroyRef),
    );
  }

  /**
   * Mirrors each emitted state into the Job Center. A no-op unless the caller
   * opted in, and a pure side effect either way — the stream, its phases and
   * its completion are untouched, so every existing consumer behaves exactly as
   * before. Upserts are keyed on `kind:jobId`, so `startAndPoll` delegating to
   * `pollStatus` writes the same row twice rather than two rows.
   */
  private registerInto(
    options: ExportJobPollOptions,
  ): (source: Observable<ExportJobState>) => Observable<ExportJobState> {
    const register = options.register;
    if (!register) {
      return (source) => source;
    }

    return (source) =>
      source.pipe(
        tap((state) => {
          if (!state.jobId) {
            return;
          }
          this.registry.recordStandard({
            jobId: state.jobId,
            resourceKey: register.resourceKey,
            kind: register.kind,
            phase: state.phase,
            status: state.status,
            message: state.message,
          });
        }),
      );
  }

  private toStatusState(
    jobId: string,
    response: ExportJobStatusResponse | undefined,
    pollCount: number,
    maxPolls: number,
  ): ExportJobState {
    if (!response) {
      return { phase: 'failed', jobId, pollCount, message: 'errors.generic' };
    }

    if (response.status === 'COMPLETED') {
      return {
        phase: 'ready',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    if (response.status === 'FAILED') {
      return {
        phase: 'failed',
        jobId,
        status: response.status,
        response,
        pollCount,
        message: response.error,
      };
    }

    if (response.status === 'EXPIRED') {
      return {
        phase: 'expired',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    if (pollCount >= maxPolls) {
      return {
        phase: 'timeout',
        jobId,
        status: response.status,
        response,
        pollCount,
      };
    }

    return {
      phase: 'polling',
      jobId,
      status: response.status,
      response,
      pollCount,
    };
  }

  private toErrorState(error: unknown, jobId?: string, pollCount?: number): ExportJobState {
    if (error instanceof TimeoutError && jobId !== undefined && pollCount !== undefined) {
      return { phase: 'timeout', jobId, pollCount };
    }

    const apiError = isApiError(error)
      ? error
      : {
          statusCode: 0,
          message: error instanceof Error ? error.message : 'errors.generic',
        };

    if (jobId !== undefined && pollCount !== undefined) {
      return {
        phase: 'expired',
        jobId,
        pollCount,
        message: apiError.message,
        error: apiError,
      };
    }

    return {
      phase: 'failed',
      jobId,
      pollCount,
      message: apiError.message,
      error: apiError,
    };
  }
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}
