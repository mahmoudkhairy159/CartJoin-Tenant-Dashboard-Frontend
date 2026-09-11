import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ShippingZoneFormComponent } from './shipping-zone-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ShippingZoneFormComponent', () => {
  let fixture: ComponentFixture<ShippingZoneFormComponent>;
  let http: HttpTestingController;

  function setUp(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [ShippingZoneFormComponent],
      providers: [
        provideRouter([{ path: 'shipping-zones', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(params)) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(ShippingZoneFormComponent);
    fixture.detectChanges();
  }

  function flushZone(regions: readonly unknown[] = []): void {
    http
      .expectOne((r) => r.url === apiUrl('/shipping/zones/4') && r.method === 'GET')
      .flush(envelope(zone(regions)));
    fixture.detectChanges();
  }

  it('creates at the zone collection with the full region list', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    component.form.patchValue({ name: 'Gulf' });
    component.regionType.setValue('country');
    component.addRegion({ id: 12, name: 'Kuwait' });
    component.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/zones') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['name']).toBe('Gulf');
    expect(body['regions']).toEqual([{ regionable_type: 'country', regionable_id: 12 }]);
    expect(Object.keys(body)).not.toContain('tenant_id');

    request.flush(envelope(null));
  });

  /**
   * The reason this spec exists. Sending `regions` replaces the stored set, so
   * an edit that never touched the list must omit the key — otherwise saving a
   * renamed zone would silently empty its geography.
   */
  it('omits regions entirely when the list was not touched', () => {
    setUp({ id: '4' });
    render();
    flushZone([region(12, 'Kuwait')]);

    fixture.componentInstance.form.patchValue({ name: 'Gulf states' });
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/zones/4') && r.method === 'PUT',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['name']).toBe('Gulf states');
    expect(Object.keys(body)).not.toContain('regions');

    request.flush(envelope(null));
  });

  it('sends the whole remaining list once a region is removed', () => {
    setUp({ id: '4' });
    render();
    flushZone([region(12, 'Kuwait'), region(13, 'Bahrain')]);

    fixture.componentInstance.removeRegion(0);
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping/zones/4') && r.method === 'PUT',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['regions']).toEqual([{ regionable_type: 'country', regionable_id: 13 }]);

    request.flush(envelope(null));
  });

  it('ignores a region that is already in the list', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    component.regionType.setValue('city');
    component.addRegion({ id: 9, name: 'Doha' });
    component.addRegion({ id: 9, name: 'Doha' });

    expect(component.regions().length).toBe(1);
  });

  /** The same id at two levels is two different places. */
  it('treats the same id at a different level as a different region', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    component.regionType.setValue('country');
    component.addRegion({ id: 9, name: 'Qatar' });
    component.regionType.setValue('city');
    component.addRegion({ id: 9, name: 'Doha' });

    expect(component.regions().length).toBe(2);
  });

  /** Without the eager-loaded record there is only an id, so that is shown. */
  it('labels a region with no loaded record by its id', () => {
    setUp({ id: '4' });
    render();
    flushZone([{ id: 1, regionable_type: 'state', regionable_id: 77 }]);

    expect(fixture.componentInstance.regions()[0]?.label).toBe('#77');
  });

  // No `http.verify()`: the region picker's `entity-select` fetches its country
  // feed as soon as it renders, and that background request is not what any of
  // these tests is about.
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function zone(regions: readonly unknown[]) {
  return {
    id: 4,
    tenant_id: 1,
    name: 'Gulf',
    is_active: true,
    sort_order: 0,
    regions,
    created_at: null,
    updated_at: null,
  };
}

function region(id: number, name: string) {
  return {
    id,
    regionable_type: 'country',
    regionable_id: id,
    regionable: { id, name },
  };
}
