import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { canTransitionTo } from '@domain/models/tenant-vendor.model';
import { TenantVendorsApiService } from './tenant-vendors-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('TenantVendorsApiService', () => {
  let service: TenantVendorsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantVendorsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the three prefixed paths', () => {
    service.listVendors().subscribe();
    expectOne('/tenant-vendors', 'GET').flush(page());

    service.showVendor(3).subscribe();
    expectOne('/tenant-vendors/3', 'GET').flush(envelope(vendor()));

    service.listAddresses().subscribe();
    expectOne('/vendor-addresses', 'GET').flush(page());

    service.listPayoutAccounts().subscribe();
    expectOne('/vendor-payout-accounts', 'GET').flush(page());
  });

  /** Four separate POST routes, each with its own permission key. */
  it('posts each status move to its own route', () => {
    service.approveVendor(3).subscribe();
    expectOne('/tenant-vendors/3/approve', 'POST').flush(envelope(null));

    service.suspendVendor(3).subscribe();
    expectOne('/tenant-vendors/3/suspend', 'POST').flush(envelope(null));

    service.rejectVendor(3).subscribe();
    expectOne('/tenant-vendors/3/reject', 'POST').flush(envelope(null));

    // The route is `/pending` even though the controller action is `markPending`.
    service.markVendorPending(3).subscribe();
    expectOne('/tenant-vendors/3/pending', 'POST').flush(envelope(null));
  });

  /** The target status is implied by the route, never accepted from the body. */
  it('sends only notes with a status move', () => {
    service.approveVendor(3, { notes: 'Docs checked' }).subscribe();

    const body = expectOne('/tenant-vendors/3/approve', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body).toEqual({ notes: 'Docs checked' });
    expect(Object.keys(body)).not.toContain('status');
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('sends the commission as a string on its own route', () => {
    service.updateVendorCommission(3, { commission_percentage: '12.50' }).subscribe();

    const request = expectOne('/tenant-vendors/3/commission', 'POST');
    const body = request.request.body as Record<string, unknown>;
    expect(body['commission_percentage']).toBe('12.50');
    expect(typeof body['commission_percentage']).toBe('string');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
  });

  it('sends only the filters each index whitelists', () => {
    service.listVendors({ status: TenantVendorStatus.APPROVED, vendorId: 7 }).subscribe();
    const vendorParams = expectOne('/tenant-vendors', 'GET').request.params;
    expect(vendorParams.get('status')).toBe(String(TenantVendorStatus.APPROVED));
    expect(vendorParams.get('vendorId')).toBe('7');
    expect(vendorParams.has('tenantId')).toBe(false);

    service.listAddresses({ vendorId: 7, type: VendorAddressType.WAREHOUSE }).subscribe();
    const addressParams = expectOne('/vendor-addresses', 'GET').request.params;
    expect(addressParams.get('type')).toBe(String(VendorAddressType.WAREHOUSE));
    expect(addressParams.has('status')).toBe(false);

    service.listPayoutAccounts({ provider: 'stripe', isVerified: 1 }).subscribe();
    const payoutParams = expectOne('/vendor-payout-accounts', 'GET').request.params;
    expect(payoutParams.get('provider')).toBe('stripe');
    expect(payoutParams.get('isVerified')).toBe('1');

    http.match(() => true).forEach((request) => request.flush(page()));
  });

  /**
   * The picker feeds the `vendorId` filter on addresses and payout accounts,
   * which wants the vendor's id — not the association's.
   */
  it('projects vendor ids, not association ids, into picker options', () => {
    let options: readonly { id: number; name: string }[] = [];
    service.vendorOptionsSource().subscribe((result) => {
      options = result?.items ?? [];
    });

    expectOne('/tenant-vendors', 'GET').flush(
      envelope({
        data: [vendor()],
        pagination: { current_page: 1, per_page: 50, total: 1, last_page: 1, from: 1, to: 1 },
      }),
    );

    expect(options).toEqual([{ id: 7, name: 'Acme Supplies' }]);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/**
 * The map exists so the dashboard offers only moves that can succeed. If it
 * drifts from `TenantVendorStatus::canTransitionTo()` the UI starts promising
 * 422s, so the documented edges are pinned here.
 */
describe('tenant vendor state machine', () => {
  it('allows exactly the five documented edges', () => {
    expect(canTransitionTo(TenantVendorStatus.PENDING, TenantVendorStatus.APPROVED)).toBe(true);
    expect(canTransitionTo(TenantVendorStatus.PENDING, TenantVendorStatus.REJECTED)).toBe(true);
    expect(canTransitionTo(TenantVendorStatus.APPROVED, TenantVendorStatus.SUSPENDED)).toBe(true);
    expect(canTransitionTo(TenantVendorStatus.SUSPENDED, TenantVendorStatus.APPROVED)).toBe(true);
    expect(canTransitionTo(TenantVendorStatus.SUSPENDED, TenantVendorStatus.PENDING)).toBe(true);
  });

  it('refuses the moves the backend answers with a 422', () => {
    expect(canTransitionTo(TenantVendorStatus.APPROVED, TenantVendorStatus.PENDING)).toBe(false);
    expect(canTransitionTo(TenantVendorStatus.APPROVED, TenantVendorStatus.REJECTED)).toBe(false);
    expect(canTransitionTo(TenantVendorStatus.PENDING, TenantVendorStatus.SUSPENDED)).toBe(false);
  });

  /** Rejected is terminal: nothing leads back out of it. */
  it('lets nothing out of rejected', () => {
    for (const target of [
      TenantVendorStatus.PENDING,
      TenantVendorStatus.APPROVED,
      TenantVendorStatus.SUSPENDED,
    ]) {
      expect(canTransitionTo(TenantVendorStatus.REJECTED, target)).toBe(false);
    }
  });

  it('refuses a self-transition', () => {
    for (const status of [
      TenantVendorStatus.PENDING,
      TenantVendorStatus.APPROVED,
      TenantVendorStatus.SUSPENDED,
      TenantVendorStatus.REJECTED,
    ]) {
      expect(canTransitionTo(status, status)).toBe(false);
    }
  });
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

function vendor() {
  return {
    id: 3,
    tenant_id: 1,
    vendor_id: 7,
    status: TenantVendorStatus.APPROVED,
    commission_percentage: '12.50',
    approved_by_id: 1,
    approved_by_type: 'tenant_admin',
    approved_at: null,
    first_approved_by_id: 1,
    first_approved_by_type: 'tenant_admin',
    first_approved_at: null,
    notes: null,
    created_at: null,
    updated_at: null,
    vendor: {
      id: 7,
      name: 'Acme Supplies',
      slug: 'acme-supplies',
      logo_url: null,
      email: 'sales@acme.example',
      phone: null,
      website: null,
    },
  };
}
