import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../testing/api-url';
import { ServiceCaseStatus } from '@domain/enums';
import { OperationsApiService } from './operations-api.service';

describe('Marketplace operations tenant contract', () => {
  let api: OperationsApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OperationsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it.each([
    ['payment-reconciliation', 'payment_id'],
    ['refund-reconciliation', 'refund_id'],
  ] as const)('filters the %s history by the exact source key', (queue, sourceKey) => {
    api.reconciliationHistory(queue, 43, 2).subscribe();
    const request = http.expectOne((candidate) => candidate.url === apiUrl('/' + queue));
    expect(request.request.params.keys()).toEqual([sourceKey, 'page']);
    expect(request.request.params.get(sourceKey)).toBe('43');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ success: true, statusCode: 200, data: { items: [], pagination: {} } });
  });

  it('uses the owning case endpoint and queues evidence without sending tenant identity', () => {
    const id = '5c2aadce-1725-4db4-8051-eefc1802d888';
    const selection = { queue: 'payment-reconciliation', id, tenantId: 8 } as const;
    api.reconciliationDetail(selection).subscribe();
    const detail = http.expectOne(apiUrl('/payment-reconciliation/' + id));
    expect(detail.request.method).toBe('GET');
    expect(detail.request.params.keys()).toEqual([]);
    detail.flush({ success: true, statusCode: 200, data: { id, tenant_id: 8 } });

    const input = {
      request_key: 'f6e640a4-e40f-431d-afba-04b089a9a3bb',
      revision: 3,
      event_id: 45,
    };
    api
      .reconciliationCommand(selection, 'submit-evidence', input)
      .subscribe((item) => expect(item?.state).toBe('checking'));
    const command = http.expectOne(apiUrl('/payment-reconciliation/' + id + '/submit-evidence'));
    expect(command.request.method).toBe('POST');
    expect(command.request.body).toEqual(input);
    expect(command.request.headers.has('X-Tenant-ID')).toBe(false);
    command.flush(
      { success: true, statusCode: 202, data: { id, tenant_id: 8, state: 'checking' } },
      { status: 202, statusText: 'Accepted' },
    );
  });
  it('sends the reviewed revision and durable key without tenant scope', () => {
    const command = {
      expected_revision: 8,
      idempotency_key: 'stable-review-key',
      message: 'Reviewed the latest vendor response.',
      outcome: ServiceCaseStatus.RESOLVED,
    };
    api.review(12, command).subscribe();
    const request = http.expectOne(apiUrl('/marketplace-operations/cases/12/review'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(command);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({ success: true, statusCode: 200, data: { id: 12 } });
  });
  it('retains populated server pagination rather than treating the response as an array', () => {
    api.cases(2, ServiceCaseStatus.WARNING).subscribe((page) => {
      expect(page?.items[0]?.id).toBe(12);
      expect(page?.pagination.current_page).toBe(2);
    });
    const request = http.expectOne(
      (candidate) =>
        candidate.url === apiUrl('/marketplace-operations/cases') &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('case_status') === String(ServiceCaseStatus.WARNING),
    );
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ id: 12 }],
        pagination: { total: 16, current_page: 2, last_page: 2, per_page: 15 },
      },
    });
  });
  it('loads history with a cursor rather than repeatedly loading the entire conversation', () => {
    api.events(12, 77).subscribe();
    const request = http.expectOne(
      (candidate) =>
        candidate.url === apiUrl('/marketplace-operations/cases/12/events') &&
        candidate.params.get('before_id') === '77',
    );
    request.flush({ success: true, statusCode: 200, data: { items: [], next_before_id: null } });
  });
  it('opens the participant picker without sending an empty search string', () => {
    api.participants().subscribe();
    const request = http.expectOne(
      (candidate) =>
        candidate.url === apiUrl('/marketplace-operations/participants') &&
        candidate.params.get('page') === '1',
    );
    expect(request.request.params.has('search')).toBe(false);
    request.flush({
      success: true,
      statusCode: 200,
      data: { items: [], pagination: { current_page: 1, last_page: 1, per_page: 25, total: 0 } },
    });
  });
});
