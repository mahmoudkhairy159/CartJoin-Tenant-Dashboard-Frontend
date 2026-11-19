import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionRuleStatus } from '@domain/enums/commission-rule-status';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionStatus } from '@domain/enums/commission-status';
import {
  MANUAL_COMMISSION_ADJUSTMENT_TYPES,
  canActivateRule,
  canDeactivateRule,
  isSystemOnlyAdjustmentType,
  ruleScopeKind,
} from '@domain/models/commission.model';
import { CommissionsApiService } from './commissions-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('CommissionsApiService', () => {
  let service: CommissionsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CommissionsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** `data` + `meta` — the third pagination envelope `ApiClient` normalises. */
  it('reads the meta envelope the commission collections use', () => {
    let result: { items: unknown[]; pagination: { total: number; per_page: number } } | undefined;
    service.listCommissions().subscribe((value) => (result = value));

    expectOne('/commissions', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 1 }],
        meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
      },
    });

    expect(result?.items.length).toBe(1);
    expect(result?.pagination.per_page).toBe(15);
  });

  /**
   * The reason this spec exists. `amountRange` and `dateRange` must arrive as
   * real two-element arrays; a comma-joined scalar fails the filter's own
   * `count($range) === 2` guard and is silently dropped.
   */
  it('sends the two ranges as indexed query arrays', () => {
    service
      .listCommissions({
        amountRange: ['10.00', '99.99'],
        dateRange: ['2026-01-01', '2026-02-01'],
        status: CommissionStatus.AVAILABLE,
        vendorId: 3,
      })
      .subscribe();

    const request = expectOne('/commissions', 'GET');
    expect(request.request.params.get('amountRange[0]')).toBe('10.00');
    expect(request.request.params.get('amountRange[1]')).toBe('99.99');
    expect(request.request.params.get('dateRange[0]')).toBe('2026-01-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-02-01');
    expect(request.request.params.get('status')).toBe(String(CommissionStatus.AVAILABLE));
    expect(request.request.params.get('vendorId')).toBe('3');
    request.flush(page());
  });

  /** Every filter class implements `tenantId`; this client never sends it. */
  it('never sends a tenant scope on any of the three lists', () => {
    service.listCommissions({ search: 'x' }).subscribe();
    const commissions = expectOne('/commissions', 'GET');
    expect(commissions.request.params.has('tenantId')).toBe(false);
    expect(commissions.request.headers.has('X-Tenant-ID')).toBe(false);
    commissions.flush(page());

    service.listRules({ search: 'x' }).subscribe();
    const rules = expectOne('/commission-rules', 'GET');
    expect(rules.request.params.has('tenantId')).toBe(false);
    rules.flush(page());

    service.listAdjustments({ search: 'x' }).subscribe();
    const adjustments = expectOne('/commission-adjustments', 'GET');
    expect(adjustments.request.params.has('tenantId')).toBe(false);
    adjustments.flush(page());
  });

  /** A `GET` carrying its inputs as query parameters, which is what the API reads. */
  it('previews against the live cascade without writing anything', () => {
    service.preview({ vendor_id: 4, amount: '250.00', quantity: 2 }).subscribe();

    const request = expectOne('/commissions/preview', 'GET');
    expect(request.request.params.get('vendor_id')).toBe('4');
    expect(request.request.params.get('amount')).toBe('250.00');
    expect(request.request.params.get('quantity')).toBe('2');
    // Omitted optionals are not sent as empty strings.
    expect(request.request.params.has('product_id')).toBe(false);
    request.flush(envelope({ commission: { amount: '25.00' }, base: { base: '250.00' } }));
  });

  it('passes the normalized as-of instant and currency to preview', () => {
    service
      .preview({ vendor_id: 4, currency_id: 3, amount: '10.00', as_of: '2099-01-02T01:02:03Z' })
      .subscribe();
    const request = expectOne('/commissions/preview', 'GET');
    expect(request.request.params.get('currency_id')).toBe('3');
    expect(request.request.params.get('as_of')).toBe('2099-01-02T01:02:03Z');
  });

  it('captures a whole order, not a line', () => {
    service.capture({ order_id: 77 }).subscribe();
    expect(expectOne('/commissions/capture', 'POST').request.body).toEqual({ order_id: 77 });
  });

  it('drives the rule apiResource and its two lifecycle verbs', () => {
    const payload = { type: CommissionRuleType.PERCENTAGE, value: '12.50', vendor_id: 4 };

    service.createRule(payload).subscribe();
    expect(expectOne('/commission-rules', 'POST').request.body).toEqual(payload);

    service.updateRule(9, payload).subscribe();
    expectOne('/commission-rules/9', 'PUT');

    service.deleteRule(9).subscribe();
    expectOne('/commission-rules/9', 'DELETE');

    service.activateRule(9).subscribe();
    expectOne('/commission-rules/9/activate', 'POST');

    service.deactivateRule(9).subscribe();
    expectOne('/commission-rules/9/deactivate', 'POST');
  });

  /** Signed amount, and a reason every selectable type requires. */
  it('writes a manual adjustment with a signed amount', () => {
    service
      .createAdjustment({
        idempotency_key: 'adjustment-intent',
        vendor_id: 4,
        currency_id: 1,
        amount: '-15.00',
        type: CommissionAdjustmentType.CORRECTION,
        reason: 'Overcharged',
      })
      .subscribe();

    const body = expectOne('/commission-adjustments', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['amount']).toBe('-15.00');
    expect(body['idempotency_key']).toBe('adjustment-intent');
    expect(body['type']).toBe(CommissionAdjustmentType.CORRECTION);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** The rules the services enforce, mirrored as hints for the UI. */
describe('commission domain rules', () => {
  /** Scope is at most one column, and the API has no field that says which. */
  it('derives which scope column a rule uses', () => {
    expect(ruleScopeKind(rule({ vendor_id: 4 }))).toBe('vendor');
    expect(ruleScopeKind(rule({ product_id: 9 }))).toBe('product');
    expect(ruleScopeKind(rule({ category_id: 2 }))).toBe('category');
    expect(ruleScopeKind(rule())).toBe('tenant');
  });

  it('offers activate and deactivate from opposite states only', () => {
    expect(canActivateRule(CommissionRuleStatus.INACTIVE)).toBe(true);
    expect(canActivateRule(CommissionRuleStatus.ACTIVE)).toBe(false);
    expect(canDeactivateRule(CommissionRuleStatus.ACTIVE)).toBe(true);
    expect(canDeactivateRule(null)).toBe(false);
  });

  /** Refund and return belong to the refund pipeline, not to an operator. */
  it('offers only the three types an operator may write', () => {
    expect(MANUAL_COMMISSION_ADJUSTMENT_TYPES).toEqual([
      CommissionAdjustmentType.CORRECTION,
      CommissionAdjustmentType.GOODWILL,
      CommissionAdjustmentType.MANUAL,
    ]);
    expect(isSystemOnlyAdjustmentType(CommissionAdjustmentType.REFUND)).toBe(true);
    expect(isSystemOnlyAdjustmentType(CommissionAdjustmentType.RETURN)).toBe(true);
    expect(isSystemOnlyAdjustmentType(CommissionAdjustmentType.MANUAL)).toBe(false);
  });
});

function rule(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    vendor_id: null,
    product_id: null,
    category_id: null,
    type: CommissionRuleType.PERCENTAGE,
    type_label: 'Percentage',
    value: '10.00',
    priority: 0,
    status: CommissionRuleStatus.ACTIVE,
    status_label: 'Active',
    created_at: null,
    updated_at: null,
    ...overrides,
  } as Parameters<typeof ruleScopeKind>[0];
}

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
}
