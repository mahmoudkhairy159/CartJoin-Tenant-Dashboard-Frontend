import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendorDetailComponent } from './tenant-vendor-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('TenantVendorDetailComponent', () => {
  let fixture: ComponentFixture<TenantVendorDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [TenantVendorDetailComponent],
      providers: [
        provideRouter([{ path: 'tenant-vendors', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id: '3' }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render(status: TenantVendorStatus): void {
    fixture = TestBed.createComponent(TenantVendorDetailComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/tenant-vendors/3'))
      .flush(envelope({ ...vendor(), status }));
    fixture.detectChanges();
  }

  function offeredTargets(): readonly TenantVendorStatus[] {
    return fixture.componentInstance.availableActions().map((action) => action.target);
  }

  afterEach(() => {
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(null));
        }
      });
    http.verify();
  });

  /**
   * The point of the whole component. The backend answers an illegal edge with
   * a 422, so offering all four buttons would teach the operator nothing.
   */
  it('offers only the moves that are legal from the current status', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.PENDING);

    expect(offeredTargets()).toEqual([TenantVendorStatus.APPROVED, TenantVendorStatus.REJECTED]);
  });

  it('offers only suspend from approved', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.APPROVED);

    expect(offeredTargets()).toEqual([TenantVendorStatus.SUSPENDED]);
  });

  it('offers approve and pending from suspended', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.SUSPENDED);

    expect(offeredTargets()).toEqual([TenantVendorStatus.APPROVED, TenantVendorStatus.PENDING]);
  });

  /** Terminal, and the screen says so rather than showing an empty row. */
  it('offers nothing from rejected and explains why', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.REJECTED);

    expect(offeredTargets()).toEqual([]);
    expect(fixture.componentInstance.isRejected()).toBe(true);
    expect(find('tenant-vendor-rejected-notice')).not.toBeNull();
  });

  /** Each move has its own key, so a role can approve without being able to reject. */
  it('hides a legal move the role does not hold the key for', () => {
    setUp();
    signInWith(['tenant-vendors.show', 'tenant-vendors.approve'] as PermissionKey[]);
    render(TenantVendorStatus.PENDING);

    expect(offeredTargets()).toEqual([TenantVendorStatus.APPROVED]);
  });

  it('shows no actions at all for a read-only role', () => {
    setUp();
    signInWith(['tenant-vendors.show'] as PermissionKey[]);
    render(TenantVendorStatus.PENDING);

    expect(offeredTargets()).toEqual([]);
    expect(find('tenant-vendor-no-actions')).not.toBeNull();
  });

  it('loads the current commission into the editor', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.APPROVED);

    expect(fixture.componentInstance.commissionForm.controls.commission_percentage.value).toBe(
      '12.50',
    );
  });

  it('refuses a commission above 100 without calling the API', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.APPROVED);

    fixture.componentInstance.commissionForm.controls.commission_percentage.setValue('120');
    fixture.componentInstance.saveCommission();

    http.expectNone((r) => r.method === 'POST');
    expect(fixture.componentInstance.commissionError()).toBe(
      'tenantVendors.commission.errors.invalid',
    );
  });

  it('posts a valid commission as a string', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.APPROVED);

    fixture.componentInstance.commissionForm.controls.commission_percentage.setValue('7.25');
    fixture.componentInstance.saveCommission();

    const body = http.expectOne(
      (r) => r.url === apiUrl('/tenant-vendors/3/commission') && r.method === 'POST',
    ).request.body as Record<string, unknown>;
    expect(body['commission_percentage']).toBe('7.25');
  });

  /**
   * `commission_percentage` is the only key
   * `UpdateTenantVendorCommissionRequest` validates. Before this a 422 could
   * reach only the panel alert and the raw input carried no message.
   */
  it('marks the commission control when the server answers 422', () => {
    setUp();
    signInAsOwner();
    render(TenantVendorStatus.APPROVED);

    fixture.componentInstance.commissionForm.controls.commission_percentage.setValue('7.25');
    fixture.componentInstance.saveCommission();

    http
      .expectOne((r) => r.url === apiUrl('/tenant-vendors/3/commission') && r.method === 'POST')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { commission_percentage: ['The commission must not exceed the plan cap.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    const control = fixture.componentInstance.commissionForm.controls.commission_percentage;
    expect(control.hasError('api')).toBe(true);
    expect(fixture.componentInstance.commissionControlError()).toBe(
      'The commission must not exceed the plan cap.',
    );
    // Nothing was left over, so the panel alert stays quiet rather than repeating it.
    expect(fixture.componentInstance.commissionError()).toBeNull();
  });

  /** A first read owns the page; a re-read only dims what is already on it. */
  it('collapses into the loading block only on a first read', () => {
    setUp();
    signInAsOwner();
    fixture = TestBed.createComponent(TenantVendorDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    http.expectOne((r) => r.url === apiUrl('/tenant-vendors/3')).flush(envelope(vendor()));
    fixture.detectChanges();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Acme Supplies');

    http.expectOne((r) => r.url === apiUrl('/tenant-vendors/3')).flush(envelope(vendor()));
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function vendor() {
  return {
    id: 3,
    tenant_id: 1,
    vendor_id: 7,
    status: TenantVendorStatus.PENDING,
    commission_percentage: '12.50',
    approved_by_id: null,
    approved_by_type: null,
    approved_at: null,
    first_approved_by_id: null,
    first_approved_by_type: null,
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
