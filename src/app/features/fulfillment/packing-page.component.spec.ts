import { I18nService } from '@core/i18n/i18n.service';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { PackingManifestState } from '@domain/enums/packing-manifest-state';
import { PackingApiService } from './packing-api.service';
import { PackingPageComponent } from './packing-page.component';
import { PackingState, allocationProblem } from './packing.model';

function state(): PackingState {
  return {
    order_id: 7,
    tenant_id: 1,
    vendor_id: 2,
    order_number: 'ORDER-7',
    items: [
      {
        id: 11,
        vendor_id: 2,
        sku: 'SKU',
        product_name: 'Lamp',
        quantity: 3,
        refunded_quantity: 1,
        required_quantity: 2,
      },
    ],
    parcels: [
      {
        id: 5,
        vendor_id: 2,
        status: ShipmentStatus.PENDING,
        tracking_number: null,
        shipped_at: null,
        delivered_at: null,
        voided_at: null,
        has_handoff_evidence: false,
        has_test_evidence: false,
        last_evidence_id: null,
      },
    ],
    allocations: [],
    status: PackingManifestState.DRAFT,
    revision: 1,
    sealed_revision: null,
    sealed_at: null,
    content_fingerprint: 'a'.repeat(64),
    readiness_errors: ['Incomplete'],
    complete: false,
    order_ready: true,
    order_blocked_reason: null,
    can_save: true,
    can_seal: false,
    can_reopen: false,
    can_void: true,
    can_create_parcel: true,
    events: [],
    history_before_id: null,
  };
}

describe('Packing quantities', () => {
  it('allows an empty or partial draft without inventing allocations', () => {
    expect(allocationProblem(state(), [])).toBeNull();
    expect(
      allocationProblem(state(), [{ shipment_id: 5, order_item_id: 11, quantity: 1 }]),
    ).toBeNull();
  });
  it('uses physical remaining units rather than purchased or monetary amounts', () => {
    expect(allocationProblem(state(), [{ shipment_id: 5, order_item_id: 11, quantity: 3 }])).toBe(
      'packing.overAllocated',
    );
  });
  it.each([0, -1, 1.5, NaN, Infinity])('rejects invalid quantity %s', (quantity) => {
    expect(allocationProblem(state(), [{ shipment_id: 5, order_item_id: 11, quantity }])).toBe(
      'packing.invalidRows',
    );
  });
  it('rejects duplicate item/parcel pairs, unknown items and voided parcels', () => {
    const row = { shipment_id: 5, order_item_id: 11, quantity: 1 };
    expect(allocationProblem(state(), [row, row])).toBe('packing.invalidRows');
    expect(allocationProblem(state(), [{ ...row, order_item_id: 99 }])).toBe('packing.invalidRows');
    const voided = state();
    voided.parcels[0]!.voided_at = '2026-11-18';
    expect(allocationProblem(voided, [row])).toBe('packing.invalidRows');
  });
});

describe('PackingPageComponent command safety', () => {
  let page: PackingPageComponent;
  let response: Subject<PackingState | undefined>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    command: ReturnType<typeof vi.fn>;
    createParcel: ReturnType<typeof vi.fn>;
    events: ReturnType<typeof vi.fn>;
  };
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    response = new Subject();
    params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    api = {
      show: vi.fn(() => of(state())),
      command: vi.fn(() => response),
      createParcel: vi.fn(() => of({ id: 9 })),
      events: vi.fn(),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    TestBed.configureTestingModule({
      providers: [
        { provide: PackingApiService, useValue: api },
        { provide: I18nService, useValue: { language: () => 'en' } },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new PackingPageComponent());
  });
  function draft() {
    page.addRow();
    page.reason.set('Packed after checking the physical units.');
  }

  it('requires an actual time and explicit evidence mode before store confirmation', () => {
    page.state.update((record) => ({ ...record!, can_confirm_physical: true }));
    page.reason.set('Reviewed the physical delivery receipt with the customer.');
    page.command('confirm-physical');
    expect(api.command).not.toHaveBeenCalled();
    page.physicalParcel.set(5);
    page.physicalStatus.set(6);
    page.physicalTime.set('2026-11-18T12:30');
    page.physicalMode.set('test');
    page.command('confirm-physical');
    expect(api.command).toHaveBeenCalledWith(7, 'confirm-physical', expect.objectContaining({
      shipment_id: 5, physical_status: 6, is_test: true, occurred_at: expect.stringMatching(/\+00:00$/),
    }));
  });

  it('does not offer store confirmation or reconciliation without separate capabilities', () => {
    page.reason.set('Inspected the customer proof and financial readiness.');
    page.command('confirm-physical');
    page.command('retry-fulfillment');
    expect(api.command).not.toHaveBeenCalled();
  });

  it('never allocates, saves or confirms on initial read', () => {
    expect(page.rows()).toEqual([]);
    expect(page.dirty()).toBe(false);
    expect(api.command).not.toHaveBeenCalled();
  });
  it('preserves draft and reason on failure and reuses the exact retry command', () => {
    draft();
    page.command('save');
    const body = api.command.mock.calls[0]![2];
    response.error({ statusCode: 503 });
    expect(page.rows()).toHaveLength(1);
    expect(page.reason()).toContain('physical units');
    response = new Subject();
    page.command('save');
    expect(api.command.mock.calls[1]![2]).toBe(body);
  });
  it('gives an edited command a different UUID after a failed request', () => {
    draft();
    page.command('save');
    const first = api.command.mock.calls[0]![2].idempotency_key;
    response.error({ statusCode: 503 });
    response = new Subject();
    page.reason.set('Different reviewed packing explanation.');
    page.command('save');
    expect(api.command.mock.calls[1]![2].idempotency_key).not.toBe(first);
  });
  it('blocks stale writes until explicit refresh, asking before replacing dirty quantities', () => {
    draft();
    page.command('save');
    response.error({ statusCode: 409 });
    page.command('save');
    expect(api.command).toHaveBeenCalledTimes(1);
    expect(page.dirty()).toBe(true);
    expect(page.conflict()).toBe(true);
    page.refresh();
    expect(dialog.open).toHaveBeenCalled();
    expect(page.rows()).toEqual([]);
    expect(page.conflict()).toBe(false);
    expect(page.reason()).toContain('physical units');
  });
  it('does not overwrite a draft when refresh is declined', () => {
    draft();
    dialog.open.mockReturnValue({ afterClosed: () => of(false) });
    page.refresh();
    expect(page.rows()).toHaveLength(1);
    expect(api.show).toHaveBeenCalledTimes(1);
  });
  it('does not confirm unsaved local quantities or an incomplete server snapshot', () => {
    draft();
    page.command('seal');
    expect(api.command).not.toHaveBeenCalled();
    page.rows.set([]);
    page.command('seal');
    expect(api.command).not.toHaveBeenCalled();
  });
  it('requires a meaningful explanation and sends only current command fields', () => {
    page.command('save');
    expect(api.command).not.toHaveBeenCalled();
    draft();
    page.command('save');
    const body = api.command.mock.calls[0]![2];
    expect(Object.keys(body).sort()).toEqual([
      'allocations',
      'content_fingerprint',
      'expected_revision',
      'idempotency_key',
      'message',
    ]);
    expect(body.expected_revision).toBe(1);
    expect(body.content_fingerprint).toBe('a'.repeat(64));
  });
  it('accepts authoritative success, clears the draft warning and retains receipt history', () => {
    draft();
    page.command('save');
    const saved = state();
    saved.allocations = [...page.rows()];
    saved.revision = 2;
    response.next(saved);
    expect(page.state()?.revision).toBe(2);
    expect(page.reason()).toBe('');
    expect(page.hasUnsavedChanges()).toBe(false);
    expect(page.saved()).toBe(true);
  });
  it('respects server read-only capabilities', () => {
    page.state.set({ ...state(), can_save: false, can_void: false, can_reopen: false });
    draft();
    page.command('save');
    expect(page.rows()).toEqual([]);
    expect(api.command).not.toHaveBeenCalled();
  });
  it('requires confirmation and a clean draft before adding a parcel', () => {
    draft();
    page.createParcel();
    expect(api.createParcel).not.toHaveBeenCalled();
    page.rows.set([]);
    page.createParcel();
    expect(dialog.open).toHaveBeenCalled();
    expect(api.createParcel).toHaveBeenCalledWith(7, expect.any(String));
    expect(api.show).toHaveBeenCalledTimes(2);
  });
  it('replays an uncertain parcel creation with the same key after refresh', () => {
    const created = new Subject<{ id: number }>();
    api.createParcel.mockReturnValueOnce(created).mockReturnValueOnce(of({ id: 9 }));
    page.createParcel();
    created.error({ statusCode: 503 });
    const key = api.createParcel.mock.calls[0]?.[1];
    expect(page.creationUncertain()).toBe(true);
    page.refresh();
    expect(page.creationUncertain()).toBe(true);
    page.createParcel();
    expect(api.createParcel).toHaveBeenCalledTimes(2);
    expect(api.createParcel).toHaveBeenLastCalledWith(7, key);
    expect(page.creationUncertain()).toBe(false);
  });
  it('handles a reused route by prompting before discarding and loading the new order', () => {
    draft();
    params.next(convertToParamMap({ id: '8' }));
    expect(dialog.open).toHaveBeenCalled();
    expect(page.orderId).toBe(8);
    expect(api.show).toHaveBeenLastCalledWith(8);
    expect(page.reason()).toBe('');
  });
});
