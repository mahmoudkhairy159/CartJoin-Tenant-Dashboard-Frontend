import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { ReminderOperationsApiService } from './reminder-operations-api.service';

describe('Tenant review reminder API boundary', () => {
  it('uses bounded server pages and a request-scoped reason-only retry without caller supplied tenant or customer scope', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(ReminderOperationsApiService),
      http = TestBed.inject(HttpTestingController);
    api.list(2).subscribe();
    const list = http.expectOne(
      (request) =>
        request.url === apiUrl('/review-reminders') && request.params.get('page') === '2',
    );
    expect(list.request.params.get('per_page')).toBe('20');
    expect(list.request.params.keys().sort()).toEqual(['page', 'per_page']);
    list.flush({ success: true, statusCode: 200, data: { items: [] } });
    api.show(17, 3).subscribe();
    const show = http.expectOne(
      (request) =>
        request.url === apiUrl('/review-reminders/17') && request.params.get('page') === '3',
    );
    expect(show.request.params.get('per_page')).toBe('20');
    show.flush({ success: true, statusCode: 200, data: { work: { id: 17 } } });
    api.retry(17, 'Rechecked current consent and eligibility.').subscribe();
    const retry = http.expectOne(apiUrl('/review-reminders/17/retry'));
    expect(retry.request.method).toBe('POST');
    expect(retry.request.body).toEqual({ reason: 'Rechecked current consent and eligibility.' });
    retry.flush({ success: true, statusCode: 200, data: { queued_for_recheck: true } });
    http.verify();
  });
});
