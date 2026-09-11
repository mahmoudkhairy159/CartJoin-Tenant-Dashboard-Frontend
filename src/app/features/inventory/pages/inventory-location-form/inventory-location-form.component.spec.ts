import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { InventoryLocationType } from '@domain/enums/inventory-location-type';
import { InventoryLocationFormComponent } from './inventory-location-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('InventoryLocationFormComponent', () => {
  let fixture: ComponentFixture<InventoryLocationFormComponent>;
  let http: HttpTestingController;

  function setUp(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [InventoryLocationFormComponent],
      providers: [
        // The list route the form navigates back to after a save.
        provideRouter([{ path: 'inventory/locations', children: [] }]),
        provideNoopAnimations(),
        // The real error pipeline: `errorInterceptor` is what turns a raw
        // `HttpErrorResponse` into the `ApiError` the component branches on.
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
    fixture = TestBed.createComponent(InventoryLocationFormComponent);
    fixture.detectChanges();
  }

  function setField(testId: string, value: string): void {
    const input = fixture.nativeElement.querySelector(
      `[data-testid="${testId}"]`,
    ) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  /**
   * The reason this spec exists. `StoreInventoryLocationRequest` validates
   * `name.en` and `name.ar`; every other translatable form on this surface
   * sends `en: { name }`, and sending that shape here is a 422.
   */
  it('sends the name as name.en / name.ar, not en.name / ar.name', () => {
    setUp();
    render();

    setField('location-code', 'WH-1');
    setField('location-name-en', 'Main warehouse');
    setField('location-name-ar', 'المستودع الرئيسي');
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/inventory/locations') && r.method === 'POST',
    );
    const body = request.request.body as Record<string, unknown>;

    expect(body['name']).toEqual({ en: 'Main warehouse', ar: 'المستودع الرئيسي' });
    expect(Object.keys(body)).not.toContain('en');
    expect(Object.keys(body)).not.toContain('ar');
    expect(Object.keys(body)).not.toContain('tenant_id');

    request.flush(envelope(location()));
  });

  /** Arabic is `nullable` server-side, so an untouched field is null, not ''. */
  it('sends a null Arabic name rather than an empty string', () => {
    setUp();
    render();

    setField('location-code', 'WH-2');
    setField('location-name-en', 'Overflow');
    fixture.componentInstance.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/inventory/locations') && r.method === 'POST',
    );
    expect((request.request.body as { name: { ar: unknown } }).name.ar).toBeNull();
    request.flush(envelope(location()));
  });

  it('does not submit without a code and an English name', () => {
    setUp();
    render();

    fixture.componentInstance.submit();

    http.expectNone((r) => r.method === 'POST');
  });

  /** `type` arrives as `{ value, label }`, so the control takes `.value`. */
  it('loads an existing location and unwraps the enum object', () => {
    setUp({ id: '3' });
    render();

    http
      .expectOne((r) => r.url === apiUrl('/inventory/locations/3') && r.method === 'GET')
      .flush(envelope(location()));
    fixture.detectChanges();

    expect(fixture.componentInstance.form.controls.type.value).toBe(
      InventoryLocationType.WAREHOUSE,
    );
    expect(fixture.componentInstance.form.controls.code.value).toBe('WH-1');
    expect(fixture.componentInstance.isCreateMode()).toBe(false);
  });

  it('shows not-found rather than an error when the id belongs to another store', () => {
    setUp({ id: '999' });
    render();

    http
      .expectOne((r) => r.url === apiUrl('/inventory/locations/999'))
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  afterEach(() => {
    // Requests the component abandoned (a superseded cascade fetch, anything
    // still open when the fixture tears down) are already cancelled, and
    // flushing one throws — which would then leave the TestBed instantiated
    // and break the *next* test rather than this one.
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(null));
        }
      });
    http.verify();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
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
