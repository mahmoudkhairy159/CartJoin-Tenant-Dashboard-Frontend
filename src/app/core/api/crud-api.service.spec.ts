import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ApiClient } from './api-client.service';
import { CrudApiService } from './crud-api.service';
import { apiUrl } from '../../../testing/api-url';

interface TestResource {
  id: number;
  name: string;
}

class TestCrudApiService extends CrudApiService<TestResource> {
  constructor(api: ApiClient) {
    super(api, 'widgets');
  }
}

/** A resource whose toggle route deviates from the PATCH default (rule 13). */
class PutToggleApiService extends CrudApiService<TestResource> {
  constructor(api: ApiClient) {
    super(api, 'tenants', { toggleActiveVerb: 'PUT' });
  }
}

class RejectingImportApiService extends CrudApiService<TestResource> {
  constructor(api: ApiClient) {
    super(api, 'widgets', { importFileValidator: () => 'errors.import.tooLarge' });
  }
}

describe('CrudApiService', () => {
  let service: TestCrudApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = new TestCrudApiService(TestBed.inject(ApiClient));
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('updates records with PUT at the resource item path', () => {
    service.update(7, { name: 'Updated' }).subscribe();

    const request = http.expectOne(apiUrl('/widgets/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Updated' });
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });

  it('method-spoofs multipart updates with POST and _method=PUT in the form body', () => {
    const body = new FormData();
    body.append('name', 'Updated');

    const serviceWithMultipart = service as TestCrudApiService & {
      updateMultipart(id: number, formData: FormData): Observable<TestResource | undefined>;
    };
    serviceWithMultipart.updateMultipart(7, body).subscribe();

    const request = http.expectOne(apiUrl('/widgets/7'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBe(body);
    expect(body.get('_method')).toBe('PUT');
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });

  it('toggles is_active with PATCH by default', () => {
    service.toggleActive(7).subscribe();

    const request = http.expectOne(apiUrl('/widgets/7/toggle-is-active'));
    expect(request.request.method).toBe('PATCH');
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });

  it('honours a resource that declares a different toggle verb', () => {
    new PutToggleApiService(TestBed.inject(ApiClient)).toggleActive(3).subscribe();

    const request = http.expectOne(apiUrl('/tenants/3/toggle-is-active'));
    expect(request.request.method).toBe('PUT');
    request.flush({ success: true, statusCode: 200, message: 'ok' });
  });

  it('polls an async export at the job status path', () => {
    service.exportStatus('job-1').subscribe();

    const request = http.expectOne(apiUrl('/widgets/export/job-1/status'));
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        job_id: 'job-1',
        status: 'COMPLETED',
        requested_at: '2026-01-01T00:00:00Z',
        completed_at: '2026-01-01T00:01:00Z',
      },
    });
  });

  it('streams a synchronous export straight from GET /export', () => {
    service.downloadSyncExport({ search: 'ops' }).subscribe();

    const request = http.expectOne(apiUrl('/widgets/export?search=ops'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });

  it('rejects an invalid import file as a 422 without issuing a request', () => {
    const errors: unknown[] = [];
    new RejectingImportApiService(TestBed.inject(ApiClient))
      .startImport({ file: new File(['x'], 'admins.txt') })
      .subscribe({ error: (error: unknown) => errors.push(error) });

    expect(errors).toEqual([
      {
        statusCode: 422,
        message: 'errors.import.tooLarge',
        errors: { file: ['errors.import.tooLarge'] },
      },
    ]);
    http.expectNone(apiUrl('/widgets/import'));
  });
});
