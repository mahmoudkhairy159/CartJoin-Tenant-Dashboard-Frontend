import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ExportJobStatusResponse } from '@domain/models/export-job.model';
import { ExportJobService } from './export-job.service';

describe('ExportJobService', () => {
  let service: ExportJobService;
  let destroyRef: TestDestroyRef;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ExportJobService);
    destroyRef = new TestDestroyRef();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls immediately and then every 3 seconds until COMPLETED', () => {
    const status = vi
      .fn<() => Observable<ExportJobStatusResponse>>()
      .mockReturnValueOnce(of(statusResponse('QUEUED')))
      .mockReturnValueOnce(of(statusResponse('PROCESSING')))
      .mockReturnValueOnce(of(statusResponse('COMPLETED')));
    const phases: string[] = [];

    service.pollStatus('job-1', status, { destroyRef }).subscribe((state) => {
      phases.push(state.phase);
    });

    // The first poll is scheduled at 0ms rather than fired synchronously, so under fake timers the
    // clock has to reach 0 before it runs. "Immediately" means "without waiting a full interval".
    vi.advanceTimersByTime(0);

    expect(status).toHaveBeenCalledTimes(1);
    expect(phases).toEqual(['polling']);

    vi.advanceTimersByTime(2_999);
    expect(status).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(status).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(3_000);

    expect(status).toHaveBeenCalledTimes(3);
    expect(phases).toEqual(['polling', 'polling', 'ready']);

    vi.advanceTimersByTime(3_000);
    expect(status).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['COMPLETED', 'ready'],
    ['FAILED', 'failed'],
    ['EXPIRED', 'expired'],
  ] as const)('stops polling on %s', (status, phase) => {
    const statusRequest = vi.fn(() => of(statusResponse(status)));
    const phases: string[] = [];

    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe((state) => {
      phases.push(state.phase);
    });

    vi.advanceTimersByTime(6_000);

    expect(statusRequest).toHaveBeenCalledTimes(1);
    expect(phases).toEqual([phase]);
  });

  it('maps an explicit EXPIRED status response to the expired phase', () => {
    const statusRequest = vi.fn(() => of(statusResponse('EXPIRED')));
    const states: Array<{ phase: string; status: string | undefined }> = [];

    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe((state) => {
      states.push({ phase: state.phase, status: state.status });
    });
    vi.advanceTimersByTime(0);

    expect(statusRequest).toHaveBeenCalledTimes(1);
    expect(states).toEqual([{ phase: 'expired', status: 'EXPIRED' }]);
  });

  it('stops polling when the owning destroy ref is destroyed', () => {
    const statusRequest = vi.fn(() => of(statusResponse('PROCESSING')));

    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe();
    vi.advanceTimersByTime(0);
    expect(statusRequest).toHaveBeenCalledTimes(1);

    destroyRef.destroy();
    vi.advanceTimersByTime(12_000);

    expect(statusRequest).toHaveBeenCalledTimes(1);
  });

  it('keeps an active status request across polling ticks', () => {
    const reply = new Subject<ExportJobStatusResponse>();
    const statusRequest = vi.fn(() => reply.asObservable());
    const receive = vi.fn();
    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe(receive);

    vi.advanceTimersByTime(6_500);
    expect(statusRequest).toHaveBeenCalledTimes(1);
    expect(receive).not.toHaveBeenCalled();

    reply.next(statusResponse('COMPLETED'));
    vi.advanceTimersByTime(3_000);
    expect(statusRequest).toHaveBeenCalledTimes(1);
    expect(receive).toHaveBeenCalledWith(expect.objectContaining({ phase: 'ready', pollCount: 1 }));
  });

  it('keeps the original job available for re-check after a status request times out', () => {
    const statusRequest = vi.fn(() => NEVER);
    const receive = vi.fn();
    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe(receive);

    vi.advanceTimersByTime(30_000);
    expect(statusRequest).toHaveBeenCalledTimes(1);
    expect(receive).toHaveBeenCalledExactlyOnceWith({
      phase: 'timeout',
      jobId: 'job-1',
      pollCount: 1,
    });
  });

  it('caps stalled jobs at 40 polls and emits a timeout phase', () => {
    const statusRequest = vi.fn(() => of(statusResponse('QUEUED')));
    const phases: string[] = [];

    service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe((state) => {
      phases.push(state.phase);
    });

    vi.advanceTimersByTime(39 * 3_000);

    expect(statusRequest).toHaveBeenCalledTimes(40);
    expect(phases.at(-1)).toBe('timeout');

    vi.advanceTimersByTime(3_000);
    expect(statusRequest).toHaveBeenCalledTimes(40);
  });

  it.each([
    [400, 'Export job cannot be downloaded anymore.'],
    [403, 'You do not have permission to view this export job.'],
    [404, 'This job is missing or unavailable for the current admin.'],
  ] as const)(
    'keeps terminal HTTP errors in the re-run state: %s %s',
    (statusCode, serverMessage) => {
      const statusRequest = vi.fn(() => throwError(() => apiError(statusCode, serverMessage)));
      const states: Array<ReturnType<typeof terminalStateSnapshot>> = [];

      service.pollStatus('job-1', statusRequest, { destroyRef }).subscribe((state) => {
        states.push(terminalStateSnapshot(state));
      });
      vi.advanceTimersByTime(0);

      expect(statusRequest).toHaveBeenCalledTimes(1);
      expect(states).toEqual([
        {
          phase: 'expired',
          jobId: 'job-1',
          pollCount: 1,
          message: serverMessage,
          errorMessage: serverMessage,
          errorStatusCode: statusCode,
          status: undefined,
        },
      ]);

      vi.advanceTimersByTime(9_000);
      expect(statusRequest).toHaveBeenCalledTimes(1);
    },
  );

  it('does not poll when the export dispatch fails with the empty-export 400', () => {
    const startRequest = vi.fn(() =>
      throwError(() => apiError(400, 'No admins found matching the specified criteria.')),
    );
    const statusRequest = vi.fn(() => of(statusResponse('QUEUED')));
    const phases: string[] = [];

    service.startAndPoll(startRequest, statusRequest, { destroyRef }).subscribe((state) => {
      phases.push(state.phase);
    });

    expect(startRequest).toHaveBeenCalledTimes(1);
    expect(statusRequest).not.toHaveBeenCalled();
    expect(phases).toEqual(['starting', 'failed']);
  });
});

function statusResponse(status: ExportJobStatusResponse['status']): ExportJobStatusResponse {
  return {
    job_id: 'job-1',
    status,
    requested_at: '2026-08-17T10:00:00+00:00',
    completed_at: status === 'COMPLETED' ? '2026-08-17T10:00:03+00:00' : null,
    ...(status === 'FAILED' ? { error: 'The export failed.' } : {}),
  };
}

function apiError(statusCode: number, message: string): ApiError {
  return { statusCode, message };
}

function terminalStateSnapshot(state: {
  phase: string;
  jobId?: string;
  pollCount?: number;
  message?: string;
  error?: ApiError;
  status?: string;
}): {
  phase: string;
  jobId?: string;
  pollCount?: number;
  message?: string;
  errorMessage?: string;
  errorStatusCode?: number;
  status?: string;
} {
  return {
    phase: state.phase,
    jobId: state.jobId,
    pollCount: state.pollCount,
    message: state.message,
    errorMessage: state.error?.message,
    errorStatusCode: state.error?.statusCode,
    status: state.status,
  };
}

class TestDestroyRef implements DestroyRef {
  private callbacks: Array<() => void> = [];
  readonly destroyed = false;

  onDestroy(callback: () => void): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter((registered) => registered !== callback);
    };
  }

  destroy(): void {
    [...this.callbacks].forEach((callback) => callback());
    this.callbacks = [];
  }
}
