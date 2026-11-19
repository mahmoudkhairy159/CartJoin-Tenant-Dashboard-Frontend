import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith, tenantAdminWithPermissions } from '../../../../../testing/session.stub';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import { CodRemittancesComponent } from './cod-remittances.component';

describe('legacy COD remittances session scope', () => {
  it('cancels the old read when a second operator enters the same tenant and clears data after grant loss', async () => {
    await TestBed.configureTestingModule({
      imports: [CodRemittancesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    })
      .overrideComponent(CodRemittancesComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const reconcile = SHIPPING_PROVIDER_PERMISSIONS.reconcileCod;
    const session = signInWith([reconcile]);
    const http = TestBed.inject(HttpTestingController);
    const path = apiUrl('/shipping-providers/bosta/remittances');
    const fixture = TestBed.createComponent(CodRemittancesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const previous = http.expectOne(({ url }) => url === path);

    session.setTenantAdmin({ ...tenantAdminWithPermissions([reconcile]), id: 2 });
    fixture.detectChanges();
    expect(previous.cancelled).toBe(true);
    http
      .expectOne(({ url }) => url === path)
      .flush({
        success: true,
        statusCode: 200,
        data: {
          items: [{ id: 8, status: 'attention' }],
          bindings: [{ id: 17, active: true }],
          pagination: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
        },
      });
    expect(component.bindingId()).toBe(17);
    expect(component.page()?.items[0]?.id).toBe(8);

    session.setTenantAdmin({ ...tenantAdminWithPermissions([]), id: 2 });
    expect(component.bindingId()).toBeNull();
    expect(component.page()).toBeNull();
    component.retry(8);
    component.load();
    fixture.detectChanges();
    http.expectNone(({ url }) => url.startsWith(path));
    http.verify();
  });
});
