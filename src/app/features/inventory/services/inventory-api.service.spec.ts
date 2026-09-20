import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { InventoryAdjustmentStatus } from '@domain/enums/inventory-adjustment-status';
import { InventoryLocationType } from '@domain/enums/inventory-location-type';
import { InventoryMovementType } from '@domain/enums/inventory-movement-type';
import { InventoryApiService, locationLabel } from './inventory-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('InventoryApiService', () => {
  let service: InventoryApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InventoryApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the four prefixed paths the route file declares', () => {
    service.listLocations().subscribe();
    expectOne('/inventory/locations', 'GET').flush(page());

    service.showLocation(3).subscribe();
    expectOne('/inventory/locations/3', 'GET').flush(envelope(location()));

    service.listBalances().subscribe();
    expectOne('/inventory/balances', 'GET').flush(page());

    service.listAdjustments().subscribe();
    expectOne('/inventory/adjustments', 'GET').flush(page());

    service.listMovements().subscribe();
    expectOne('/inventory/movements', 'GET').flush(page());
  });

  /**
   * The whole point of the per-resource param builders. Locations go through
   * the base controller (`per_page`); the other three are hand-written
   * (`perPage`). Getting this wrong is silent — the size is ignored.
   */
  it('sends per_page to locations and perPage to the other three', () => {
    service.listLocations({ per_page: 50 }).subscribe();
    const locations = expectOne('/inventory/locations', 'GET');
    expect(locations.request.params.get('per_page')).toBe('50');
    expect(locations.request.params.has('perPage')).toBe(false);
    locations.flush(page());

    service.listBalances({ per_page: 50 }).subscribe();
    service.listAdjustments({ per_page: 50 }).subscribe();
    service.listMovements({ per_page: 50 }).subscribe();

    for (const path of ['/inventory/balances', '/inventory/adjustments', '/inventory/movements']) {
      const request = expectOne(path, 'GET');
      expect(request.request.params.get('perPage')).toBe('50');
      expect(request.request.params.has('per_page')).toBe(false);
      request.flush(page());
    }
  });

  it('defaults each page size to what its own controller defaults to', () => {
    service.listLocations().subscribe();
    const locations = expectOne('/inventory/locations', 'GET');
    expect(locations.request.params.get('per_page')).toBe('10');
    locations.flush(page());

    service.listMovements().subscribe();
    const movements = expectOne('/inventory/movements', 'GET');
    expect(movements.request.params.get('perPage')).toBe('15');
    movements.flush(page());
  });

  it('sends only the keys each controller whitelists', () => {
    service
      .listMovements({ type: InventoryMovementType.ADJUSTMENT_OUT, variantId: 7, locationId: 2 })
      .subscribe();

    const request = expectOne('/inventory/movements', 'GET');
    const params = request.request.params;
    expect(params.get('type')).toBe(String(InventoryMovementType.ADJUSTMENT_OUT));
    expect(params.get('variantId')).toBe('7');
    expect(params.get('locationId')).toBe('2');
    expect(params.has('status')).toBe(false);
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * Every inventory filter class returns the builder untouched for anything
   * that is not `count($dates) === 2`, so a comma-joined scalar would silently
   * filter nothing. It must go out as a real two-element query array.
   */
  it('sends dateRange as the two-element array Laravel requires', () => {
    service.listAdjustments({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();
    const adjustments = expectOne('/inventory/adjustments', 'GET');
    expect(adjustments.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(adjustments.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(adjustments.request.params.has('dateRange')).toBe(false);
    adjustments.flush(page());

    service.listMovements({ dateRange: ['2026-08-01', '2026-08-31'] }).subscribe();
    const movements = expectOne('/inventory/movements', 'GET');
    expect(movements.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(movements.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(movements.request.params.has('dateRange')).toBe(false);
    movements.flush(page());
  });

  it('omits dateRange entirely when it is unset', () => {
    service.listAdjustments({ status: InventoryAdjustmentStatus.PENDING }).subscribe();
    const adjustments = expectOne('/inventory/adjustments', 'GET');
    expect(adjustments.request.params.has('dateRange')).toBe(false);
    expect(adjustments.request.params.has('dateRange[0]')).toBe(false);
    expect(adjustments.request.params.has('dateRange[1]')).toBe(false);
    adjustments.flush(page());

    service.listMovements({}).subscribe();
    const movements = expectOne('/inventory/movements', 'GET');
    expect(movements.request.params.has('dateRange')).toBe(false);
    expect(movements.request.params.has('dateRange[0]')).toBe(false);
    expect(movements.request.params.has('dateRange[1]')).toBe(false);
    movements.flush(page());
  });

  /**
   * The locations and balances controllers do **not** whitelist `dateRange`,
   * so neither builder may invent it.
   */
  it('never sends dateRange to locations or balances', () => {
    service.listLocations().subscribe();
    const locations = expectOne('/inventory/locations', 'GET');
    expect(locations.request.params.has('dateRange[0]')).toBe(false);
    locations.flush(page());

    service.listBalances().subscribe();
    const balances = expectOne('/inventory/balances', 'GET');
    expect(balances.request.params.has('dateRange[0]')).toBe(false);
    balances.flush(page());
  });

  /** `show` takes a variant id, not a balance id — the route says `{variantId}`. */
  it('reads a balance by variant id', () => {
    service.showBalanceForVariant(42).subscribe();
    expectOne('/inventory/balances/42', 'GET').flush(envelope(balance()));
  });

  it('posts an adjustment without a location, which the backend resolves', () => {
    service
      .createAdjustment({
        reason: 'Stocktake',
        notes: null,
        items: [{ variant_id: 7, quantity_change: -2 }],
      })
      .subscribe();

    const request = expectOne('/inventory/adjustments', 'POST');
    const body = request.request.body as Record<string, unknown>;
    expect(body['reason']).toBe('Stocktake');
    expect(body['items']).toHaveLength(1);
    expect(Object.keys(body)).not.toContain('location_id');
    expect(Object.keys(body)).not.toContain('tenant_id');
    request.flush(envelope(adjustment()), { status: 201, statusText: 'Created' });
  });

  /**
   * The location payload nests locales under the field, the opposite of every
   * other translatable resource on this surface.
   */
  it('sends the location name as name.en / name.ar', () => {
    service
      .createLocation({
        code: 'WH-1',
        name: { en: 'Main warehouse', ar: 'المستودع الرئيسي' },
        type: InventoryLocationType.WAREHOUSE,
      })
      .subscribe();

    const body = expectOne('/inventory/locations', 'POST').request.body as Record<string, unknown>;
    expect(body['name']).toEqual({ en: 'Main warehouse', ar: 'المستودع الرئيسي' });
    expect(Object.keys(body)).not.toContain('en');

    http.match(() => true).forEach((request) => request.flush(envelope(location())));
  });

  it('offers only active locations as picker options, labelled by code', () => {
    let options: readonly { id: number; name: string }[] = [];
    service.locationOptionsSource({ search: 'wh' }).subscribe((result) => {
      options = result?.items ?? [];
    });

    const request = expectOne('/inventory/locations', 'GET');
    expect(request.request.params.get('isActive')).toBe('1');
    expect(request.request.params.get('search')).toBe('wh');
    request.flush(
      envelope({
        data: [location()],
        pagination: { current_page: 1, per_page: 50, total: 1, last_page: 1, from: 1, to: 1 },
      }),
    );

    expect(options).toEqual([{ id: 3, name: 'WH-1 — Main warehouse' }]);
  });

  it('falls back to the bare code when a location has no translated name', () => {
    expect(locationLabel({ ...location(), name: null })).toBe('WH-1');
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

function location() {
  return {
    id: 3,
    tenant_id: 1,
    code: 'WH-1',
    name: 'Main warehouse',
    type: { value: InventoryLocationType.WAREHOUSE, label: 'Warehouse' },
    tenant_branch_id: null,
    is_active: true,
    created_at: null,
    updated_at: null,
  };
}

function balance() {
  return {
    id: 1,
    variant_id: 42,
    location_id: 3,
    on_hand: 10,
    reserved: 2,
    available: 8,
    low_stock_threshold: 5,
    is_low_stock: false,
    created_at: null,
    updated_at: null,
  };
}

function adjustment() {
  return {
    id: 9,
    tenant_id: 1,
    location_id: 3,
    reason: 'Stocktake',
    notes: null,
    status: { value: 2, label: 'Applied' },
    items: [],
    created_at: null,
    updated_at: null,
  };
}
