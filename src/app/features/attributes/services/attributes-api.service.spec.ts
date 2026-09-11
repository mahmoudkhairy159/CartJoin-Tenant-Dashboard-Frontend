import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AttributeType } from '@domain/enums/attribute-type';
import { AttributesApiService } from './attributes-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('AttributesApiService', () => {
  let service: AttributesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AttributesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** All three sit under the `product/` module prefix, like products do. */
  it('uses the three module-prefixed apiResource paths', () => {
    service.listGroups().subscribe();
    expectOne('/product/attribute-groups', 'GET').flush(page());

    service.createGroup(groupPayload()).subscribe();
    expectOne('/product/attribute-groups', 'POST').flush(envelope(group()));

    service.listAttributes().subscribe();
    expectOne('/product/attributes', 'GET').flush(page());

    service.showAttribute(6).subscribe();
    expectOne('/product/attributes/6', 'GET').flush(envelope(attribute()));

    service.listValues().subscribe();
    expectOne('/product/attribute-values', 'GET').flush(page());

    service.createValue({ ...valuePayload(), attribute_id: 6 }).subscribe();
    expectOne('/product/attribute-values', 'POST').flush(envelope(null));
  });

  it('sends the four filters the attribute index implements', () => {
    service
      .listAttributes({
        search: 'colour',
        type: AttributeType.COLOR,
        attributeGroupId: 2,
        isFilterable: 1,
        isRequired: 0,
      })
      .subscribe();

    const request = expectOne('/product/attributes', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('colour');
    expect(params.get('type')).toBe(String(AttributeType.COLOR));
    expect(params.get('attributeGroupId')).toBe('2');
    expect(params.get('isFilterable')).toBe('1');
    expect(params.get('isRequired')).toBe('0');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** `AttributeGroupController::indexFilters()` reads `search` and nothing else. */
  it('sends only paging and search to the group index', () => {
    service.listGroups({ search: 'specs', page: 2, per_page: 30 }).subscribe();

    const params = expectOne('/product/attribute-groups', 'GET').request.params;
    expect(params.get('search')).toBe('specs');
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('30');
    expect(params.has('type')).toBe(false);

    http.match(() => true).forEach((request) => request.flush(page()));
  });

  /**
   * The store request accepts values inline, so a whole axis is one round trip
   * rather than one call per option.
   */
  it('creates an attribute with its values in a single call', () => {
    service
      .createAttribute({
        en: { name: 'Colour' },
        ar: { name: 'اللون' },
        type: AttributeType.COLOR,
        values: [valuePayload()],
      })
      .subscribe();

    const request = expectOne('/product/attributes', 'POST');
    const body = request.request.body as Record<string, unknown>;
    expect(body['values']).toHaveLength(1);
    expect(Object.keys(body)).not.toContain('tenant_id');
    request.flush(envelope(attribute()));
  });

  it('never sends tenant_id on any of the three resources', () => {
    service.createGroup(groupPayload()).subscribe();
    const groupRequest = expectOne('/product/attribute-groups', 'POST');
    expect(Object.keys(groupRequest.request.body as object)).not.toContain('tenant_id');
    groupRequest.flush(envelope(group()));

    service.createValue({ ...valuePayload(), attribute_id: 6 }).subscribe();
    const valueRequest = expectOne('/product/attribute-values', 'POST');
    expect(Object.keys(valueRequest.request.body as object)).not.toContain('tenant_id');
    valueRequest.flush(envelope(null));
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1, from: null, to: null },
  });
}

function group() {
  return {
    id: 2,
    tenant_id: 1,
    name: 'Specifications',
    sort_order: 1,
    created_at: null,
    updated_at: null,
  };
}

function attribute() {
  return {
    id: 6,
    tenant_id: 1,
    attribute_group_id: 2,
    name: 'Colour',
    type: AttributeType.COLOR,
    is_filterable: true,
    is_required: false,
    sort_order: 1,
    created_at: null,
    updated_at: null,
    values: [],
  };
}

function groupPayload() {
  return { en: { name: 'Specifications' }, ar: { name: 'المواصفات' } };
}

function valuePayload() {
  return {
    en: { label: 'Red', value: 'red' },
    ar: { label: 'أحمر', value: 'red' },
    color_hex: '#ff0000',
  };
}
