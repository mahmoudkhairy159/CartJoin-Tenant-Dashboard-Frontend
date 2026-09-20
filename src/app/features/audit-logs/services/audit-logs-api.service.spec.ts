import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  AuditLog,
  auditLogChanges,
  auditLogExtraProperties,
  classBasename,
} from '@domain/models/audit-log.model';
import { AuditLogsApiService } from './audit-logs-api.service';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { toCsvBlob } from '@shared/utils/to-csv';
import { apiUrl } from '../../../../testing/api-url';

describe('AuditLogsApiService', () => {
  let service: AuditLogsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuditLogsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the filter methods the filter class implements, and no tenant scope', () => {
    service
      .listRecords({
        search: 'price',
        event: 'updated',
        causerType: MORPH_ACTOR_CLASSES['tenant-admin'],
        causerId: 4,
        subjectType: 'Modules\\Order\\App\\Models\\Order',
      })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('audit-logs'));
    expect(request.request.params.get('event')).toBe('updated');
    expect(request.request.params.get('causerType')).toBe(MORPH_ACTOR_CLASSES['tenant-admin']);
    expect(request.request.params.get('causerId')).toBe('4');
    expect(request.request.params.get('subjectType')).toBe('Modules\\Order\\App\\Models\\Order');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * `AuditLogFilter::dateRange()` returns the builder untouched for anything
   * that is not `count($dates) === 2`, so a comma-joined scalar would silently
   * filter nothing. It must go out as a real query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listRecords({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('audit-logs'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    request.flush(page());
  });

  it('carries dateRange into the export, without the paging', () => {
    service
      .exportRows({ page: 2, per_page: 50, dateRange: ['2026-08-01', '2026-08-31'] })
      .subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('audit-logs/export'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('page')).toBe(false);
    request.flush({ success: true, statusCode: 200, data: [] });
  });

  /**
   * The reason this spec exists: the export answers **JSON rows**, not a file,
   * so it must not be sent through the blob path — and it carries the list's
   * filters without its paging.
   */
  it('reads export rows as JSON, with the filters but not the page', () => {
    let rows: readonly AuditLog[] = [];
    service.exportRows({ page: 3, per_page: 50, event: 'deleted' }).subscribe((result) => {
      rows = result;
    });

    const request = http.expectOne((r) => r.url === apiUrl('audit-logs/export'));
    expect(request.request.responseType).toBe('json');
    expect(request.request.params.get('event')).toBe('deleted');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('per_page')).toBe(false);

    request.flush({ success: true, statusCode: 200, data: [log()] });
    expect(rows).toHaveLength(1);
  });

  it('passes a record id through as given', () => {
    service.showRecord('01HT-abc').subscribe();
    http.expectOne((r) => r.url === apiUrl('audit-logs/01HT-abc')).flush(envelope(log()));
  });
});

describe('audit log properties', () => {
  /** Spatie writes the two halves; a `created` event has no `old`. */
  it('splits the properties bag into after and before', () => {
    const changes = auditLogChanges(
      log({ properties: { attributes: { price: '10.00' }, old: { price: '9.00' } } }),
    );

    expect(changes.attributes).toEqual({ price: '10.00' });
    expect(changes.old).toEqual({ price: '9.00' });
  });

  it('reports a missing half as null rather than an empty object', () => {
    const changes = auditLogChanges(log({ properties: { attributes: { price: '10.00' } } }));
    expect(changes.old).toBeNull();
  });

  /** A custom log's whole content can live outside the two halves. */
  it('keeps whatever else was logged', () => {
    expect(
      auditLogExtraProperties(log({ properties: { attributes: {}, ip: '10.0.0.1' } })),
    ).toEqual({ ip: '10.0.0.1' });

    expect(auditLogExtraProperties(log({ properties: { attributes: {}, old: {} } }))).toBeNull();
    expect(auditLogExtraProperties(log({ properties: null }))).toBeNull();
  });

  /** A namespace on screen leaks the backend layout and means nothing. */
  it('reduces a class name to its basename', () => {
    expect(classBasename('Modules\\Order\\App\\Models\\Order')).toBe('Order');
    expect(classBasename(null)).toBeNull();
  });
});

describe('toCsvBlob', () => {
  it('quotes every field and doubles an inner quote', async () => {
    const blob = toCsvBlob(
      [{ name: 'A "quoted" name' }],
      [{ header: 'Name', value: (row) => row.name }],
    );

    const text = await blob.text();
    expect(text).toContain('"Name"');
    expect(text).toContain('"A ""quoted"" name"');
    // CRLF, so Excel reads the rows without help.
    expect(text).toContain('\r\n');
  });

  /** `properties` is the reason an audit row is worth exporting. */
  it('JSON-encodes an object instead of stringifying it', async () => {
    const blob = toCsvBlob(
      [{ properties: { price: '10.00' } }],
      [{ header: 'Details', value: (row) => row.properties }],
    );

    expect(await blob.text()).toContain('{""price"":""10.00""}');
  });

  it('writes an empty field for null', async () => {
    const blob = toCsvBlob([{ value: null }], [{ header: 'V', value: (row) => row.value }]);
    expect((await blob.text()).endsWith('""')).toBe(true);
  });
});

function log(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: 1,
    log_name: 'default',
    description: 'updated',
    event: 'updated',
    batch_uuid: null,
    subject_type: 'Modules\\Order\\App\\Models\\Order',
    subject_id: 12,
    causer_type: MORPH_ACTOR_CLASSES['tenant-admin'],
    causer_id: 4,
    properties: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  };
}

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  });
}
