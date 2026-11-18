import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { TenantShippingProvider } from '@domain/models/shipping-provider.model';
import { ShippingProviderListComponent } from './shipping-provider-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ShippingProviderListComponent', () => {
  let fixture: ComponentFixture<ShippingProviderListComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [ShippingProviderListComponent],
      providers: [
        provideRouter([{ path: 'shipping-providers', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(rows: readonly TenantShippingProvider[] = [binding()]): void {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === apiUrl('/shipping-providers') && r.method === 'GET')
      .flush(page(rows));
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. Every route in the module is keyed by the
   * **platform provider's** id; the binding's own id (`42` in the fixture)
   * would 404. Two different numbers make the mistake visible.
   */
  it('activates by the provider id, not the binding id', () => {
    setUp();
    render([binding({ id: 42, provider_id: 7, is_active: 0 })]);

    fixture.componentInstance.toggleActive(binding({ id: 42, provider_id: 7, is_active: 0 }));

    http
      .expectOne((r) => r.url === apiUrl('/shipping-providers/7/activate') && r.method === 'POST')
      .flush({ success: true, statusCode: 200, data: null });

    http.expectOne((r) => r.url === apiUrl('/shipping-providers') && r.method === 'GET');
  });

  it('deactivates an active binding on the deactivate route', () => {
    setUp();
    render();

    fixture.componentInstance.toggleActive(binding({ is_active: 1 }));

    http
      .expectOne((r) => r.url === apiUrl('/shipping-providers/7/deactivate') && r.method === 'POST')
      .flush({ success: true, statusCode: 200, data: null });

    http.expectOne((r) => r.url === apiUrl('/shipping-providers') && r.method === 'GET');
  });

  it('changes vendor label policy by provider id after explicit confirmation', () => {
    setUp();
    render();
    vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as ReturnType<MatDialog['open']>);
    fixture.componentInstance.confirmVendorLabelPolicy(
      binding({ id: 42, provider_id: 7, vendor_label_purchase_enabled: 0 }),
    );
    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping-providers/7/vendor-label-policy') && r.method === 'PUT',
    );
    expect(request.request.body).toEqual({ enabled: true });
    request.flush({ success: true, statusCode: 200, data: null });
    http
      .expectOne((r) => r.url === apiUrl('/shipping-providers') && r.method === 'GET')
      .flush(page([binding({ vendor_label_purchase_enabled: 1 })]));
  });

  it('links the credentials editor by the provider id', () => {
    setUp();
    render();

    expect(fixture.componentInstance.credentialsLink(binding({ id: 42, provider_id: 7 }))).toEqual([
      '/shipping-providers',
      7,
      'credentials',
    ]);
  });

  /**
   * Both flags are advertised capabilities, joined for the row. The translate
   * stub echoes keys, so the assertion is about which labels were chosen.
   */
  it('summarises what the carrier supports', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    expect(component.capabilityText(binding())).toBe(
      'shippingProviders.capabilities.labels · shippingProviders.capabilities.tracking',
    );
    expect(
      component.capabilityText(
        binding({
          provider: {
            id: 7,
            code: 'dhl',
            name: 'DHL',
            supports_labels: 0,
            supports_tracking: 0,
          },
        }),
      ),
    ).toBe('shippingProviders.capabilities.none');
  });

  it('sends no tenant scope on the list request', () => {
    setUp();
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/shipping-providers') && r.method === 'GET',
    );
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page([]));
  });

  afterEach(() => http.verify());
});

function binding(overrides: Partial<TenantShippingProvider> = {}): TenantShippingProvider {
  return {
    id: 42,
    tenant_id: 1,
    provider_id: 7,
    is_active: 1,
    has_credentials: false,
    provider: {
      id: 7,
      code: 'dhl',
      name: 'DHL',
      supports_labels: 1,
      supports_tracking: 1,
    },
    created_at: null,
    updated_at: null,
    ...overrides,
  };
}

function page(items: readonly unknown[]) {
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
