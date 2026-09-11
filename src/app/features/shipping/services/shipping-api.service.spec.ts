import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ShipmentStatus } from '@domain/enums/shipment-status';
import { ShippingMethodType } from '@domain/enums/shipping-method-type';
import { isTerminalShipmentStatus } from '@domain/models/shipping.model';
import { ShippingApiService } from './shipping-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('ShippingApiService', () => {
  let service: ShippingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ShippingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /**
   * The route names are `shipping-zones.*` but the URLs live under a
   * `shipping/` prefix. Getting this wrong 404s every screen in the feature.
   */
  it('reads the three configuration resources from their prefixed paths', () => {
    service.listZones().subscribe();
    expectOne('/shipping/zones', 'GET').flush(page());

    service.listMethods().subscribe();
    expectOne('/shipping/methods', 'GET').flush(page());

    service.listRates().subscribe();
    expectOne('/shipping/rates', 'GET').flush(page());

    service.listShipments().subscribe();
    expectOne('/shipments', 'GET').flush(page());
  });

  /** Children are created under their parent, then maintained flat. */
  it('creates a method under its zone and updates it flat', () => {
    service.createMethod(4, { name: 'Standard', type: ShippingMethodType.FLAT_RATE }).subscribe();
    expectOne('/shipping/zones/4/methods', 'POST');

    service.updateMethod(9, { name: 'Express' }).subscribe();
    expectOne('/shipping/methods/9', 'PUT');
  });

  it('creates a rate under its method and updates it flat', () => {
    service.createRate(9, { rate: '15.00' }).subscribe();
    expectOne('/shipping/methods/9/rates', 'POST');

    service.updateRate(2, { rate: '17.50' }).subscribe();
    expectOne('/shipping/rates/2', 'PUT');
  });

  /** No zone id in the body: it is the path, and it can never change. */
  it('sends no parent id in a child payload', () => {
    service.createMethod(4, { name: 'Standard', type: ShippingMethodType.FREE }).subscribe();

    const body = expectOne('/shipping/zones/4/methods', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(Object.keys(body)).not.toContain('shipping_zone_id');
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** A decimal stays a string all the way to the wire. */
  it('sends a rate as a string, never a number', () => {
    service.createRate(9, { rate: '15.00', min_order_amount: '100.00' }).subscribe();

    const body = expectOne('/shipping/methods/9/rates', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['rate']).toBe('15.00');
    expect(body['min_order_amount']).toBe('100.00');
  });

  /** Three routes, three permissions — so three distinct calls. */
  it('separates the shipment update, tracking and event routes', () => {
    service.updateShipment(3, { status: ShipmentStatus.DISPATCHED }).subscribe();
    expectOne('/shipments/3', 'PUT');

    service.addTracking(3, { tracking_number: 'AB1' }).subscribe();
    expectOne('/shipments/3/tracking', 'POST');

    service.addEvent(3, { status: ShipmentStatus.IN_TRANSIT }).subscribe();
    expectOne('/shipments/3/events', 'POST');
  });

  it('sends only the whitelisted filters and never a tenant', () => {
    service
      .listMethods({ type: ShippingMethodType.PICKUP, shippingZoneId: 4, isActive: 1 })
      .subscribe();

    const request = expectOne('/shipping/methods', 'GET');
    expect(request.request.params.get('type')).toBe(String(ShippingMethodType.PICKUP));
    expect(request.request.params.get('shippingZoneId')).toBe('4');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * Every `listForTenant` hardcodes `paginate(15)`, so sending a size would be
   * a promise the server does not keep. `page` is still honoured.
   */
  it('never sends a page size the backend ignores', () => {
    service.listShipments({ page: 3, per_page: 50 }).subscribe();

    const request = expectOne('/shipments', 'GET');
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.has('per_page')).toBe(false);
    expect(request.request.params.has('perPage')).toBe(false);
    request.flush(page());
  });

  /** The picker feeds are the index, reshaped — there is no list-dropdown. */
  it('builds zone options from the zone index', () => {
    let options: readonly { id: number; name: string }[] | undefined;
    service.zoneOptions({ search: 'gulf' }).subscribe((result) => (options = result?.items));

    const request = expectOne('/shipping/zones', 'GET');
    expect(request.request.params.get('search')).toBe('gulf');
    request.flush(page([{ id: 4, name: 'Gulf' }]));

    expect(options).toEqual([{ id: 4, name: 'Gulf' }]);
  });

  /** A method name repeats across zones, so the option says which zone it is. */
  it('qualifies a method option with its zone when the API loaded one', () => {
    let options: readonly { id: number; name: string }[] | undefined;
    service.methodOptions().subscribe((result) => (options = result?.items));

    expectOne('/shipping/methods', 'GET').flush(
      page([
        { id: 9, name: 'Standard', shipping_zone: { id: 4, name: 'Gulf' } },
        { id: 10, name: 'Standard' },
      ]),
    );

    expect(options).toEqual([
      { id: 9, name: 'Standard — Gulf' },
      { id: 10, name: 'Standard' },
    ]);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * A chip colour and a prompt, not a guard: the API accepts a move from any
 * status to any other, so this must never be used to hide an action.
 */
describe('terminal shipment statuses', () => {
  it('treats delivered and returned as the end of the journey', () => {
    expect(isTerminalShipmentStatus(ShipmentStatus.DELIVERED)).toBe(true);
    expect(isTerminalShipmentStatus(ShipmentStatus.RETURNED)).toBe(true);
  });

  it('treats everything still moving, and an unknown status, as not terminal', () => {
    expect(isTerminalShipmentStatus(ShipmentStatus.PENDING)).toBe(false);
    expect(isTerminalShipmentStatus(ShipmentStatus.IN_TRANSIT)).toBe(false);
    expect(isTerminalShipmentStatus(null)).toBe(false);
  });
});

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
