import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment } from '@domain/models/shipping.model';
import { ShipmentDetailComponent } from './shipment-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ShipmentDetailComponent', () => {
  let fixture: ComponentFixture<ShipmentDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [ShipmentDetailComponent],
      providers: [
        provideRouter([{ path: 'shipments', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          // `app-detail-tabs` reads the `tab` query param, so the stub has to
          // carry a `queryParamMap` as well as the route params.
          useValue: {
            paramMap: of(convertToParamMap({ id: '3' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(overrides: Partial<Shipment> = {}): void {
    fixture = TestBed.createComponent(ShipmentDetailComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/shipments/3') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { ...shipment(), ...overrides } });
    fixture.detectChanges();

    // The owner may read labels, so the page fetches them alongside the record.
    http
      .expectOne((r) => r.url === apiUrl('/shipments/3/labels') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: [] });
    fixture.detectChanges();
  }

  it('generates a server-approved test label without a fake upload', () => {
    setUp();
    render();
    const component = fixture.componentInstance;
    component.providerSource({ per_page: 15 }).subscribe();
    http.expectOne(apiUrl('/shipments/3/labels/providers')).flush({
      success: true,
      statusCode: 200,
      data: [{ id: 9, name: 'Test carrier', code: 'test', label_mode: 'test', is_test: true }],
    });
    component.labelForm.patchValue({ provider_id: 9 });
    component.uploadLabel();
    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipments/3/labels') && r.method === 'POST',
    );
    const body = request.request.body as FormData;
    expect(body.get('provider_id')).toBe('9');
    expect(body.has('label')).toBe(false);
    request.flush({ success: true, statusCode: 201, data: { id: 99, is_test: true } });
    http.expectOne(apiUrl('/shipments/3')).flush({ success: true, statusCode: 200, data: { ...shipment(), tracking_number: 'CJ-TEST-TRACKING' } });
    expect(component.shipment()?.tracking_number).toBe('CJ-TEST-TRACKING');
    http
      .expectOne((r) => r.url === apiUrl('/shipments/3/labels') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: [] });
  });

  it('keeps manual label uploads required', () => {
    setUp();
    render();
    const component = fixture.componentInstance;
    component.labelForm.patchValue({ provider_id: 8 });
    component.uploadLabel();
    expect(component.labelError()).toBe('shipmentLabels.errors.fileRequired');
    http.expectNone((r) => r.method === 'POST');
  });

  /**
   * The reason this spec exists. Status, tracking and events are three routes
   * behind three separate permissions; folding them into one PUT would hand a
   * role more than it was granted.
   */
  it('records tracking on its own route, not through the shipment update', () => {
    setUp();
    render();

    fixture.componentInstance.trackingForm.patchValue({
      carrier: 'DHL',
      tracking_number: 'AB1',
    });
    fixture.componentInstance.saveTracking();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipments/3/tracking') && r.method === 'POST',
    );
    expect(request.request.body).toEqual({
      carrier: 'DHL',
      tracking_number: 'AB1',
      tracking_url: null,
    });

    request.flush({ success: true, statusCode: 200, data: null });
    // The route answers a message, so the shipment is read back.
    http.expectOne((r) => r.url === apiUrl('/shipments/3') && r.method === 'GET');
  });

  /** A cleared box means "remove this", which the API spells `null`. */
  it('clears a carrier by sending null rather than an empty string', () => {
    setUp();
    render({ carrier: 'DHL' });

    fixture.componentInstance.trackingForm.patchValue({ carrier: '   ' });
    fixture.componentInstance.saveTracking();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipments/3/tracking') && r.method === 'POST',
    );
    expect((request.request.body as Record<string, unknown>)['carrier']).toBeNull();

    request.flush({ success: true, statusCode: 200, data: null });
    http.expectOne((r) => r.url === apiUrl('/shipments/3') && r.method === 'GET');
  });

  it('appends an event on the events route', () => {
    setUp();
    render();

    fixture.componentInstance.eventForm.patchValue({
      status: ShipmentStatus.DELIVERED,
      location: 'Doha',
    });
    fixture.componentInstance.addEvent();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipments/3/events') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;
    expect(body['status']).toBe(ShipmentStatus.DELIVERED);
    expect(body['location']).toBe('Doha');
    expect(body['occurred_at']).toBeNull();

    request.flush({ success: true, statusCode: 201, data: { id: 1 } });
    http.expectOne((r) => r.url === apiUrl('/shipments/3') && r.method === 'GET');
  });

  /**
   * The backend applies no transition rule, so every status but the current one
   * is offered. Hiding the "backwards" moves would be inventing a rule.
   */
  it('offers every status except the one the shipment is already in', () => {
    setUp();
    render({ status: ShipmentStatus.DISPATCHED });

    const offered = fixture.componentInstance.availableStatuses();
    expect(offered).not.toContain(ShipmentStatus.DISPATCHED);
    expect(offered).toContain(ShipmentStatus.PENDING);
    expect(offered).toContain(ShipmentStatus.DELIVERED);
    expect(offered.length).toBe(6);
  });

  /** Only an absolute http(s) URL becomes a link; anything else is shown as text. */
  it('refuses to render a non-http tracking value as a link', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    expect(component.trackingHref('https://track.example.com/AB1')).toBe(
      'https://track.example.com/AB1',
    );
    expect(component.trackingHref('javascript:alert(1)')).toBeNull();
    expect(component.trackingHref('track.example.com')).toBeNull();
    expect(component.trackingHref(null)).toBeNull();
  });
});

function shipment(): Shipment {
  return {
    id: 3,
    tenant_id: 1,
    order_id: 11,
    vendor_id: null,
    status: ShipmentStatus.PENDING,
    status_label: 'Pending',
    carrier: null,
    tracking_number: null,
    tracking_url: null,
    shipping_method_id: null,
    shipped_at: null,
    delivered_at: null,
    events: [],
    created_at: null,
    updated_at: null,
  };
}
