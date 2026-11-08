import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiError } from '@core/models/api-error.model';
import {
  SHIPMENT_LABEL_MAX_BYTES,
  validateShipmentLabelFile,
} from '@domain/models/shipping-provider.model';
import { ShippingProvidersApiService } from './shipping-providers-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ShippingProvidersApiService', () => {
  let service: ShippingProvidersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ShippingProvidersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches available carriers under the connection route', () => {
    service.availableProviderOptions({ search: 'DHL', per_page: 25 }).subscribe();

    const request = expectOne('/shipping-providers/available', 'GET');
    expect(request.request.params.get('search')).toBe('DHL');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(page());
  });

  /**
   * Every provider route is keyed by the **platform provider's** id, not the
   * binding's. Using `binding.id` here would 404 for most stores.
   */
  it('addresses the four lifecycle routes by provider id', () => {
    service.enableProvider(7).subscribe();
    expectOne('/shipping-providers/7/enable', 'POST');

    service.activateProvider(7).subscribe();
    expectOne('/shipping-providers/7/activate', 'POST');

    service.deactivateProvider(7).subscribe();
    expectOne('/shipping-providers/7/deactivate', 'POST');

    service.detachProvider(7).subscribe();
    expectOne('/shipping-providers/7', 'DELETE');
  });

  it('replaces credentials wholesale on their own PUT route', () => {
    service.updateCredentials(7, { credentials: { api_key: 'k', api_secret: 's' } }).subscribe();

    const request = expectOne('/shipping-providers/7/credentials', 'PUT');
    expect(request.request.body).toEqual({ credentials: { api_key: 'k', api_secret: 's' } });
  });

  it('sends only the reachable quote filters and never a tenant', () => {
    service.listRateQuotes({ providerId: 7, search: 'dhl', page: 2 }).subscribe();

    const request = expectOne('/shipping-rate-quotes', 'GET');
    expect(request.request.params.get('providerId')).toBe('7');
    expect(request.request.params.get('search')).toBe('dhl');
    expect(request.request.params.has('isActive')).toBe(false);
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  it('records a quote amount as a string', () => {
    service.createRateQuote({ provider_id: 7, currency_id: 1, amount: '42.50' }).subscribe();

    const body = expectOne('/shipping-rate-quotes', 'POST').request.body as Record<string, unknown>;
    expect(body['amount']).toBe('42.50');
  });

  /** Labels hang off a shipment and come back as a plain, unpaginated array. */
  it('reads labels from the shipment-scoped route', () => {
    let labels: unknown;
    service.listLabels(3).subscribe((result) => (labels = result));

    expectOne('/shipments/3/labels', 'GET').flush({
      success: true,
      statusCode: 200,
      data: [{ id: 1, shipment_id: 3 }],
    });

    expect(labels).toEqual([{ id: 1, shipment_id: 3 }]);
  });

  it('uploads a label as multipart, with the provider id alongside the file', () => {
    service
      .createLabel(3, { label: labelFile('label.pdf'), provider_id: 7, tracking_number: 'AB1' })
      .subscribe();

    const body = expectOne('/shipments/3/labels', 'POST').request.body as FormData;
    expect(body instanceof FormData).toBe(true);
    expect(body.get('provider_id')).toBe('7');
    expect(body.get('tracking_number')).toBe('AB1');
    expect(body.get('label')).toBeInstanceOf(File);
  });

  /** Rejected before a byte is sent, in the shape a 422 would have arrived in. */
  it('refuses an unsupported label file without making a request', () => {
    let error: ApiError | undefined;
    service
      .createLabel(3, { label: labelFile('label.docx'), provider_id: 7 })
      .subscribe({ error: (caught: ApiError) => (error = caught) });

    expect(error?.statusCode).toBe(422);
    expect(error?.errors?.['label']).toEqual(['shipmentLabels.errors.unsupportedType']);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('shipment label file rules', () => {
  it('accepts every extension the backend mimes rule lists', () => {
    for (const name of ['a.pdf', 'a.zpl', 'a.png', 'a.jpg', 'a.jpeg', 'A.PDF']) {
      expect(validateShipmentLabelFile(labelFile(name))).toBeNull();
    }
  });

  it('rejects anything larger than the 10 MB cap', () => {
    const file = labelFile('a.pdf');
    Object.defineProperty(file, 'size', { value: SHIPMENT_LABEL_MAX_BYTES + 1 });

    expect(validateShipmentLabelFile(file)).toBe('shipmentLabels.errors.tooLarge');
  });

  it('rejects a file with no extension at all', () => {
    expect(validateShipmentLabelFile(labelFile('label'))).toBe(
      'shipmentLabels.errors.unsupportedType',
    );
  });
});

function labelFile(name: string): File {
  return new File(['x'], name);
}

function page(items: readonly unknown[] = []) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        current_page: 1,
        per_page: 15,
        total: items.length,
        last_page: 1,
        from: null,
        to: null,
      },
    },
  };
}
