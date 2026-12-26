import { computed, signal } from '@angular/core';
import { Observable, Subscription, exhaustMap, take, takeWhile, timeout, timer } from 'rxjs';

type Status = 'queued' | 'processing' | 'ready' | 'failed';

interface ReportJob {
  id: string;
  status: Status;
}

function pending(status: Status | undefined): boolean {
  return status === 'queued' || status === 'processing';
}

/** One instance per generation or export. The page owns scope changes and teardown. */
export class ReportJobTracker {
  readonly job = signal<ReportJob | null>(null);
  readonly active = computed(() => pending(this.job()?.status));
  readonly waiting = signal(false);
  readonly error = signal(false);
  private poll?: Subscription;

  constructor(private readonly fetchStatus: (id: string) => Observable<Status>) {}

  cancel(): void {
    this.poll?.unsubscribe();
    this.poll = undefined;
  }

  reset(): void {
    this.cancel();
    this.job.set(null);
    this.waiting.set(false);
    this.error.set(false);
  }

  /** A ready snapshot is already current. Only resume work that is still pending. */
  restore(job: ReportJob | null, onReady: () => void): void {
    if (job && pending(job.status)) {
      this.watch(job, onReady);
    } else {
      this.reset();
      this.job.set(job);
    }
  }

  watch(job: ReportJob, onReady?: () => void): void {
    this.cancel();
    this.job.set(job);
    this.waiting.set(false);
    this.error.set(false);
    if (!pending(job.status)) {
      if (job.status === 'ready') onReady?.();
      return;
    }

    // Bound timer ticks, not HTTP responses. A slow read may span multiple ticks.
    let lastStatus = job.status;
    this.poll = timer(0, 3000)
      .pipe(
        take(40),
        exhaustMap(() => this.fetchStatus(job.id).pipe(timeout(15000))),
        takeWhile((status) => pending(status), true),
      )
      .subscribe({
        next: (status) => {
          lastStatus = status;
          this.job.set({ id: job.id, status });
        },
        error: () => this.error.set(true),
        complete: () => {
          if (pending(lastStatus)) this.waiting.set(true);
          if (lastStatus === 'ready') onReady?.();
        },
      });
  }
}
