import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { GiftCardStatus } from '@domain/enums/gift-card-status';
import { GiftCardType } from '@domain/enums/gift-card-type';
import {
  canCancelGiftCard,
  canSuspendGiftCard,
  isTerminalGiftCardStatus,
} from '@domain/models/gift-card.model';
import { GiftCardsApiService } from './gift-cards-api.service';
import { apiUrl } from '../../../../testing/api-url';

const PUBLIC_ID = '5b6f1c3e-6a1d-4f0e-9a5b-2f9a1c8d7e6f';

describe('GiftCardsApiService', () => {
  let service: GiftCardsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GiftCardsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the reachable filters and never a tenant', () => {
    service
      .listRecords({ status: GiftCardStatus.ACTIVE, type: GiftCardType.COMPENSATORY, orderId: 9 })
      .subscribe();

    const request = expectOne('/gift-cards', 'GET');
    expect(request.request.params.get('status')).toBe(String(GiftCardStatus.ACTIVE));
    expect(request.request.params.get('type')).toBe(String(GiftCardType.COMPENSATORY));
    expect(request.request.params.get('orderId')).toBe('9');
    expect(request.request.params.get('per_page')).toBe('15');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * The reason this spec exists. The index's pagination block has no
   * `per_page`, so `ApiClient` falls back to the row count — which is short on
   * the last page and would make the pager's size selector jump.
   */
  it('restores the requested page size the response omits', () => {
    let result: { pagination: { per_page: number } } | undefined;
    service.listRecords({ per_page: 25 }).subscribe((value) => (result = value));

    expectOne('/gift-cards', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ public_id: PUBLIC_ID }],
        pagination: { current_page: 1, last_page: 1, total: 1 },
      },
    });

    expect(result?.pagination.per_page).toBe(25);
  });

  /** A UUID, not a numeric id — the route is `whereUuid`-constrained. */
  it('addresses a card by its public id', () => {
    service.showRecord(PUBLIC_ID).subscribe();
    expectOne(`/gift-cards/${PUBLIC_ID}`, 'GET');

    service.suspend(PUBLIC_ID, 'Fraud review').subscribe();
    expect(expectOne(`/gift-cards/${PUBLIC_ID}/suspend`, 'POST').request.body).toEqual({
      reason: 'Fraud review',
    });

    service.cancel(PUBLIC_ID, 'Issued in error').subscribe();
    expect(expectOne(`/gift-cards/${PUBLIC_ID}/cancel`, 'POST').request.body).toEqual({
      reason: 'Issued in error',
    });
  });

  /** Issuing credit is a money movement, so a retry must be recognisable. */
  it('generates an idempotency key when the caller supplies none', () => {
    service.issue({ amount: '50.00', currency_id: 1, reason: 'Goodwill' }).subscribe();

    const body = expectOne('/gift-cards', 'POST').request.body as Record<string, unknown>;
    expect(typeof body['idempotency_key']).toBe('string');
    expect((body['idempotency_key'] as string).length).toBeGreaterThan(0);
    expect(body['amount']).toBe('50.00');
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('keeps an idempotency key the caller did supply', () => {
    service
      .issue({ amount: '50.00', currency_id: 1, reason: 'Goodwill', idempotency_key: 'mine' })
      .subscribe();

    const body = expectOne('/gift-cards', 'POST').request.body as Record<string, unknown>;
    expect(body['idempotency_key']).toBe('mine');
  });

  /** Adjustments post to `/adjustments`, and the amount may be negative. */
  it('adjusts a balance with a signed amount', () => {
    service.adjust(PUBLIC_ID, { amount: '-10.00', reason: 'Correction' }).subscribe();

    const body = expectOne(`/gift-cards/${PUBLIC_ID}/adjustments`, 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['amount']).toBe('-10.00');
    expect(body['reason']).toBe('Correction');
    expect(typeof body['idempotency_key']).toBe('string');
  });

  /** A bare array, not a page — the liability route does not paginate. */
  it('reads the liability report as a plain array', () => {
    let rows: readonly unknown[] | undefined;
    service.liability().subscribe((result) => (rows = result));

    expectOne('/gift-card-liability', 'GET').flush({
      success: true,
      statusCode: 200,
      data: [{ currency_id: 1, cards: 2, outstanding: '75.00' }],
    });

    expect(rows?.length).toBe(1);
  });

  it('treats an empty liability response as no rows', () => {
    let rows: readonly unknown[] | undefined;
    service.liability().subscribe((result) => (rows = result));

    expectOne('/gift-card-liability', 'GET').flush({
      success: true,
      statusCode: 200,
      data: null,
    });

    expect(rows).toEqual([]);
  });

  /** The policy path segment is the enum's key, not its backing integer. */
  it('addresses a policy by its card-type key', () => {
    service.showPolicy('compensatory').subscribe();
    expectOne('/gift-card-policies/compensatory', 'GET');

    service.updatePolicy('purchased', { minimum_amount: '10.00' }).subscribe();
    const request = expectOne('/gift-card-policies/purchased', 'PUT');
    expect(request.request.body).toEqual({ minimum_amount: '10.00' });
  });

  it('queues an export with no body', () => {
    service.startExport().subscribe();

    const request = expectOne('/gift-card-exports', 'POST');
    expect(request.request.body).toBeNull();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** Hints for which lifecycle buttons to offer; the server re-checks each. */
describe('gift card lifecycle', () => {
  /** Depleted is still operable server-side (`GiftCardStateService::OPERABLE`), so it can be suspended. */
  it('suspends an active or depleted card', () => {
    expect(canSuspendGiftCard(GiftCardStatus.ACTIVE)).toBe(true);
    expect(canSuspendGiftCard(GiftCardStatus.DEPLETED)).toBe(true);
    expect(canSuspendGiftCard(GiftCardStatus.SUSPENDED)).toBe(false);
    expect(canSuspendGiftCard(GiftCardStatus.CANCELLED)).toBe(false);
    expect(canSuspendGiftCard(null)).toBe(false);
  });

  it('cancels anything that has not already finished', () => {
    expect(canCancelGiftCard(GiftCardStatus.ACTIVE)).toBe(true);
    expect(canCancelGiftCard(GiftCardStatus.SUSPENDED)).toBe(true);
    expect(canCancelGiftCard(GiftCardStatus.PENDING_ACTIVATION)).toBe(true);
    expect(canCancelGiftCard(GiftCardStatus.CANCELLED)).toBe(false);
    expect(canCancelGiftCard(GiftCardStatus.EXPIRED)).toBe(false);
    expect(canCancelGiftCard(null)).toBe(false);
  });

  /** A depleted card can be topped up back to active, so it is not finished. */
  it('treats expired and cancelled as finished, but not depleted', () => {
    expect(isTerminalGiftCardStatus(GiftCardStatus.DEPLETED)).toBe(false);
    expect(isTerminalGiftCardStatus(GiftCardStatus.EXPIRED)).toBe(true);
    expect(isTerminalGiftCardStatus(GiftCardStatus.CANCELLED)).toBe(true);
    expect(isTerminalGiftCardStatus(GiftCardStatus.ACTIVE)).toBe(false);
  });
});

function page() {
  return {
    success: true,
    statusCode: 200,
    data: {
      items: [],
      pagination: { current_page: 1, last_page: 1, total: 0 },
    },
  };
}
