import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { ApiClient } from './api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { ApiResponseMessageStore } from '@core/notifications/api-response-message-store';
import { apiUrl } from '../../../testing/api-url';

describe('ApiClient', () => {
  let client: ApiClient;
  let http: HttpTestingController;
  let messages: { remember: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    messages = { remember: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiResponseMessageStore, useValue: messages },
      ],
    });
    client = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('unwraps standard response data', () => {
    let result: { id: number } | undefined;
    client.get<{ id: number }>('/thing').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/thing')).flush({
      success: true,
      statusCode: 200,
      data: { id: 7 },
    });

    expect(result).toEqual({ id: 7 });
  });

  it('normalizes paginated data arrays and preserves nullable bounds', () => {
    let result: Paginated<{ id: number }> | undefined;
    client.get<Paginated<{ id: number }>>('/items').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/items')).flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 1 }],
        pagination: { total: 1, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
      },
    });

    expect(result?.items).toEqual([{ id: 1 }]);
    expect(result?.pagination.from).toBeNull();
    expect(result?.pagination.to).toBeNull();
  });

  it('normalizes paginated items arrays', () => {
    let result: Paginated<{ id: number }> | undefined;
    client.get<Paginated<{ id: number }>>('/items').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/items')).flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ id: 2 }],
        pagination: { total: 1, per_page: 15, current_page: 1, last_page: 1, from: 1, to: 1 },
      },
    });

    expect(result?.items).toEqual([{ id: 2 }]);
  });

  it('keeps availability and cohort metrics alongside normalized pagination', () => {
    type DraftPage = Paginated<{ id: string }> & { available: boolean; last_30_days: { created: number } };
    let result: DraftPage | undefined;
    client.get<DraftPage>('/order-drafts').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/order-drafts')).flush({
      success: true,
      statusCode: 200,
      data: {
        available: true,
        items: [],
        pagination: { total: 0, current_page: 1, last_page: 1 },
        last_30_days: { created: 0 },
      },
    });

    expect(result?.available).toBe(true);
    expect(result?.last_30_days).toEqual({ created: 0 });
    expect(result?.pagination.total).toBe(0);
  });

  // Commissions, commission adjustments, settlements and payouts return the
  // pager under `meta` rather than `pagination`, and omit `from`/`to` entirely.
  it('normalizes the meta pagination envelope', () => {
    let result: Paginated<{ id: number }> | undefined;
    client.get<Paginated<{ id: number }>>('/commissions').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/commissions')).flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 3 }],
        meta: { total: 100, per_page: 15, current_page: 1, last_page: 7 },
      },
    });

    expect(result?.items).toEqual([{ id: 3 }]);
    expect(result?.pagination.last_page).toBe(7);
    expect(result?.pagination.per_page).toBe(15);
    expect(result?.pagination.from).toBeNull();
    expect(result?.pagination.to).toBeNull();
  });

  // Loyalty risk alerts and the wallet reconciliation queue omit `per_page`.
  // Rows must still bind; the row count is the fallback, and services that know
  // the size they asked for overwrite it with `withRequestedPageSize()`.
  it('normalizes a pagination block that omits per_page', () => {
    let result: Paginated<{ id: number }> | undefined;
    client.get<Paginated<{ id: number }>>('/risk-alerts').subscribe((value) => (result = value));

    http.expectOne(apiUrl('/risk-alerts')).flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ id: 4 }, { id: 5 }],
        pagination: { total: 52, current_page: 1, last_page: 4 },
      },
    });

    expect(result?.items).toEqual([{ id: 4 }, { id: 5 }]);
    expect(result?.pagination.per_page).toBe(2);
    expect(result?.pagination.total).toBe(52);
  });

  it('tolerates message-only responses and any 2xx status', () => {
    let result: void | undefined = 'pending' as unknown as undefined;
    client.post<void>('/message').subscribe((value) => (result = value));

    http
      .expectOne(apiUrl('/message'))
      .flush(
        { success: true, statusCode: 201, message: 'ok' },
        { status: 201, statusText: 'Created' },
      );

    expect(result).toBeUndefined();
    expect(messages.remember).toHaveBeenCalledWith('ok');
  });

  it('does not store GET response messages for success toasts', () => {
    client.get<{ id: number }>('/thing').subscribe();

    http.expectOne(apiUrl('/thing')).flush({
      success: true,
      statusCode: 200,
      data: { id: 7 },
      message: 'Fetched.',
    });

    expect(messages.remember).not.toHaveBeenCalled();
  });

  it('downloads raw blobs without envelope unwrapping', () => {
    let result: Blob | undefined;
    client.getBlob('/exports/7', { params: { token: 'abc' } }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(apiUrl('/exports/7?token=abc'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');

    const blob = new Blob(['xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    request.flush(blob);

    expect(result).toBe(blob);
  });
});
