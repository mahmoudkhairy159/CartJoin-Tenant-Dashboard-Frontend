import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { RefreshScheduler } from './refresh.scheduler';

describe('RefreshScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('schedules renewal two minutes before expiry and can cancel it', () => {
    const scheduler = TestBed.inject(RefreshScheduler);
    const refresh = vi.fn(() => of(undefined));

    scheduler.schedule(Date.now() + 180_000, refresh);
    vi.advanceTimersByTime(59_000);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(refresh).toHaveBeenCalledTimes(1);

    scheduler.schedule(Date.now() + 180_000, refresh);
    scheduler.cancel();
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  // The backend issues 30-day credentials (expires_in_minutes: 43200), which is
  // ~2.59e9 ms — past the 2^31-1 setTimeout ceiling. A single-shot timer
  // overflowed and fired instantly, renewing right after sign-in and, because
  // the backend versions tokens, invalidating the session immediately.
  it('does not fire immediately for an expiry beyond the setTimeout ceiling', () => {
    const scheduler = TestBed.inject(RefreshScheduler);
    const refresh = vi.fn(() => of(undefined));
    const thirtyDaysMs = 43_200 * 60_000;

    scheduler.schedule(Date.now() + thirtyDaysMs, refresh);

    vi.advanceTimersByTime(1_000);
    expect(refresh).not.toHaveBeenCalled();

    // Past the 32-bit ceiling: the timer must have re-armed, not fired.
    vi.advanceTimersByTime(2_147_483_647);
    expect(refresh).not.toHaveBeenCalled();

    // Now run out the remainder, less the two-minute renewal lead.
    vi.advanceTimersByTime(thirtyDaysMs - 2_147_483_647 - 120_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('renews immediately when the credential is already inside the lead window', () => {
    const scheduler = TestBed.inject(RefreshScheduler);
    const refresh = vi.fn(() => of(undefined));

    scheduler.schedule(Date.now() + 30_000, refresh);
    vi.advanceTimersByTime(0);

    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
