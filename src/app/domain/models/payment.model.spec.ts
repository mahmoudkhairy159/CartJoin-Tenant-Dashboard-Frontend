import { RefundStatus } from '@domain/enums/refund-status';
import { REFUND_VERIFY_MIN_AGE_MS, canVerifyRefund } from '@domain/models/payment.model';

describe('canVerifyRefund', () => {
  function refundOf(
    status: RefundStatus,
    created_at: string | null,
  ): { status: RefundStatus; created_at: string | null } {
    return { status, created_at };
  }

  it('hides verify while the pending leg is younger than two minutes', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
      const created = new Date(Date.now() - (REFUND_VERIFY_MIN_AGE_MS - 1000)).toISOString();
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, created))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows verify once the pending leg has sat for two minutes', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
      // Laravel's usual ISO-8601 UTC serialization.
      const iso = new Date(Date.now() - REFUND_VERIFY_MIN_AGE_MS).toISOString();
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, iso))).toBe(true);
      // And the offset-less SQL-style datetime some resources still send.
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, '2026-11-20 11:58:00'))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides verify for any non-PENDING refund, however old', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
      const old = new Date(Date.now() - REFUND_VERIFY_MIN_AGE_MS * 10).toISOString();
      for (const status of [
        RefundStatus.MANUAL_PENDING,
        RefundStatus.SUCCEEDED,
        RefundStatus.FAILED,
      ] as RefundStatus[]) {
        expect(canVerifyRefund(refundOf(status, old))).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides verify when the created_at is missing or unparseable', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
      const fresh = new Date(Date.now() - 1000).toISOString();
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, null))).toBe(false);
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, ''))).toBe(false);
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, 'not a timestamp'))).toBe(false);
      expect(canVerifyRefund(refundOf(RefundStatus.PENDING, fresh))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
