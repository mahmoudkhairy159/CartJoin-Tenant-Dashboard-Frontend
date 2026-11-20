import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, finalize } from 'rxjs';

import { isApiRequest } from './api-request';

/**
 * Counts in-flight API requests so a caller can wait for "the requests that
 * started after X" to settle. The language switch uses it to keep the content
 * dimmed until the refetch it triggered (with the new `Accept-Language`) has
 * landed, instead of un-dimming onto stale English data.
 *
 * Requests are numbered in start order; `mark()` returns the current number,
 * and `hasActiveSince(mark)` asks whether any request numbered after it is
 * still running. Requests already in flight at the mark are ignored.
 */
@Injectable({ providedIn: 'root' })
export class HttpActivityTracker {
  private sequence = 0;
  private readonly active = new Set<number>();
  private readonly settled$ = new Subject<void>();

  /** Emits each time an API request finishes (success, error or cancel). */
  readonly settled: Observable<void> = this.settled$.asObservable();

  mark(): number {
    return this.sequence;
  }

  hasActiveSince(mark: number): boolean {
    for (const id of this.active) {
      if (id > mark) {
        return true;
      }
    }
    return false;
  }

  /** @internal Called by {@link httpActivityInterceptor}. */
  start(): number {
    const id = ++this.sequence;
    this.active.add(id);
    return id;
  }

  /** @internal Called by {@link httpActivityInterceptor}. */
  finish(id: number): void {
    if (this.active.delete(id)) {
      this.settled$.next();
    }
  }
}

export const httpActivityInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiRequest(request)) {
    return next(request);
  }

  const tracker = inject(HttpActivityTracker);
  const id = tracker.start();
  return next(request).pipe(finalize(() => tracker.finish(id)));
};
