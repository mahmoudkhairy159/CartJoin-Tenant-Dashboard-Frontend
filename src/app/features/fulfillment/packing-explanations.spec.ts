import { describe, expect, it } from 'vitest';
import { PackingState, packingBlockedMessage, packingReadinessMessages } from './packing.model';

describe('Packing explanation language', () => {
  it('uses stable translation keys while retaining the original snapshot and quantities', () => {
    const state = {
      readiness_errors: ['توزيع غير مكتمل'],
      readiness_error_codes: ['incomplete'],
      order_blocked_code: 'order_state',
      order_blocked_reason: 'حالة الطلب',
      allocations: [{ shipment_id: 4, order_item_id: 9, quantity: 2 }],
    } as PackingState;
    const before = JSON.stringify(state);
    expect(packingReadinessMessages(state)).toEqual(['packing.incompleteExplanation']);
    expect(packingBlockedMessage(state)).toBe('packing.orderStateExplanation');
    expect(JSON.stringify(state)).toBe(before);
  });
  it('retains server explanations for older contracts and unrecognized codes', () => {
    const state = {
      readiness_errors: ['A new constraint'],
      readiness_error_codes: ['future_rule'],
      order_blocked_reason: null,
    } as PackingState;
    expect(packingReadinessMessages(state)).toEqual(['A new constraint']);
    expect(packingBlockedMessage(state)).toBeNull();
    delete state.readiness_error_codes;
    expect(packingReadinessMessages(state)).toEqual(['A new constraint']);
  });
});
