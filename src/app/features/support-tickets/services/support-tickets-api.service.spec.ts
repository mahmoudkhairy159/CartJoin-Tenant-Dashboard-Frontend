import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import {
  isEmptySupportTicketUpdate,
  toSupportTicketUpdatePayload,
} from '@domain/models/support-ticket.model';
import { SupportTicketsApiService } from './support-tickets-api.service';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { apiUrl } from '../../../../testing/api-url';

describe('SupportTicketsApiService', () => {
  let service: SupportTicketsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SupportTicketsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the four exposed filters, and no tenant scope', () => {
    service
      .listRecords({
        search: 'refund',
        status: SupportTicketStatus.SUBMITTED,
        priority: SupportTicketPriority.URGENT,
        creatorType: MORPH_ACTOR_CLASSES.user,
        creatorId: 12,
      })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('support-tickets'));
    expect(request.request.params.get('search')).toBe('refund');
    expect(request.request.params.get('status')).toBe(String(SupportTicketStatus.SUBMITTED));
    expect(request.request.params.get('priority')).toBe(String(SupportTicketPriority.URGENT));
    // The filter compares against the stored FQCN, not the class basename.
    expect(request.request.params.get('creatorType')).toBe(MORPH_ACTOR_CLASSES.user);
    expect(request.request.params.get('creatorId')).toBe('12');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * `SupportTicketFilter::dateRange()` returns the builder untouched for
   * anything that is not `count($dates) === 2`, so a comma-joined scalar would
   * silently filter nothing. It must go out as a real query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('support-tickets'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listRecords({ status: SupportTicketStatus.SUBMITTED }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('support-tickets'));
    expect(request.request.params.has('dateRange')).toBe(false);
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(page());
  });

  /**
   * The reason this spec exists: an unsupported sort is dropped rather than
   * forwarded, because the backend ignores it silently and the URL would then
   * claim a sort the server never applied.
   */
  it('forwards only a sort the backend accepts', () => {
    service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
    const accepted = http.expectOne((r) => r.url === apiUrl('support-tickets'));
    expect(accepted.request.params.get('sortBy')).toBe('created_at');
    expect(accepted.request.params.get('sortDirection')).toBe('asc');
    accepted.flush(page());

    service.listRecords({ sort: { field: 'subject', direction: 'desc' } }).subscribe();
    const dropped = http.expectOne((r) => r.url === apiUrl('support-tickets'));
    expect(dropped.request.params.has('sortBy')).toBe(false);
    expect(dropped.request.params.has('sortDirection')).toBe(false);
    dropped.flush(page());
  });

  /** `PUT`, the named route — `PATCH` is the same method with the same rules. */
  it('writes with PUT and reports a message-only response as success', () => {
    let completed = false;
    service
      .updateRecord(4, { status: SupportTicketStatus.RESOLVED, response: 'Refunded.' })
      .subscribe(() => {
        completed = true;
      });

    const request = http.expectOne((r) => r.url === apiUrl('support-tickets/4'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      status: SupportTicketStatus.RESOLVED,
      response: 'Refunded.',
    });

    // `handleUpdate` answers a message with no `data`.
    request.flush({ success: true, statusCode: 200, message: 'Updated' });
    expect(completed).toBe(true);
  });
});

describe('toSupportTicketUpdatePayload', () => {
  /**
   * `response` is `sometimes|string`, not `nullable`, so a blank box is an
   * omission rather than a clear — sending `''` would stamp the reviewer for
   * no reason.
   */
  it('omits a blank response instead of sending an empty string', () => {
    const payload = toSupportTicketUpdatePayload({
      response: '   ',
      status: SupportTicketStatus.REVIEWING,
      priority: null,
    });

    expect(payload).toEqual({ status: SupportTicketStatus.REVIEWING });
    expect(isEmptySupportTicketUpdate(payload)).toBe(false);
  });

  it('trims the response it does send', () => {
    expect(
      toSupportTicketUpdatePayload({ response: '  On its way.  ', status: null, priority: null }),
    ).toEqual({ response: 'On its way.' });
  });

  /** An all-empty form would be a valid request that changes nothing. */
  it('reports an empty payload so the caller can refuse to send it', () => {
    const payload = toSupportTicketUpdatePayload({ response: '', status: null, priority: null });
    expect(payload).toEqual({});
    expect(isEmptySupportTicketUpdate(payload)).toBe(true);
  });
});

function page() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 10, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
