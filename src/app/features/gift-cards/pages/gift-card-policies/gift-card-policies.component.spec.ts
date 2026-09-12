import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { GiftCardPolicyStatus } from '@domain/enums/gift-card-policy-status';
import { GiftCardPoliciesComponent } from './gift-card-policies.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('GiftCardPoliciesComponent', () => {
  let fixture: ComponentFixture<GiftCardPoliciesComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [GiftCardPoliciesComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  /** The page opens on `purchased`, so that is the first request. */
  function render(flush: 'policy' | 'missing' = 'policy'): void {
    fixture = TestBed.createComponent(GiftCardPoliciesComponent);
    fixture.detectChanges();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/gift-card-policies/purchased') && r.method === 'GET',
    );
    if (flush === 'policy') {
      request.flush({ success: true, statusCode: 200, data: policy() });
    } else {
      request.flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    }
    fixture.detectChanges();
  }

  it('reads the policy for the type shown', () => {
    setUp();
    render();

    expect(fixture.componentInstance.form.controls.minimum_amount.value).toBe('10.00');
    expect(fixture.componentInstance.denominations()).toEqual(['25.00', '50.00']);
    expect(fixture.componentInstance.unconfigured()).toBe(false);
  });

  /**
   * The reason this spec exists. The resource casts the flags to booleans and
   * the request wants `integer|in:0,1` — sending `true` is a 422.
   */
  it('sends the flags as 0/1 integers, never booleans', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({
      purchase_refundable: true,
      stacking_enabled: false,
      notify_on_issue: true,
    });
    fixture.componentInstance.submit();

    const body = http.expectOne(
      (r) => r.url === apiUrl('/gift-card-policies/purchased') && r.method === 'PUT',
    ).request.body as Record<string, unknown>;

    expect(body['purchase_refundable']).toBe(1);
    expect(body['stacking_enabled']).toBe(0);
    expect(body['notify_on_issue']).toBe(1);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** A 404 here means "no policy row yet"; update is an upsert. */
  it('offers a blank form when no policy exists yet', () => {
    setUp();
    render('missing');

    expect(fixture.componentInstance.unconfigured()).toBe(true);
    expect(fixture.componentInstance.denominations()).toEqual([]);
    expect(fixture.componentInstance.form.controls.minimum_amount.value).toBe('');
  });

  /** Switching type re-reads that document, by its enum key. */
  it('loads the other policy by its card-type key', () => {
    setUp();
    render();

    fixture.componentInstance.selectedType.setValue('compensatory');
    http
      .expectOne((r) => r.url === apiUrl('/gift-card-policies/compensatory') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: policy() });
  });

  it('refuses a maximum below the minimum without a round trip', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({
      minimum_amount: '100.00',
      maximum_amount: '10.00',
    });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/gift-card-policies/purchased') && r.method === 'PUT');
    expect(fixture.componentInstance.hasAmountRangeError()).toBe(true);
  });

  it('ignores a duplicate or non-positive denomination', () => {
    setUp();
    render();

    const component = fixture.componentInstance;
    component.newDenomination.setValue('25.00');
    component.addDenomination();
    expect(component.denominations()).toEqual(['25.00', '50.00']);

    component.newDenomination.setValue('0');
    component.addDenomination();
    expect(component.denominations()).toEqual(['25.00', '50.00']);

    component.newDenomination.setValue('75.00');
    component.addDenomination();
    expect(component.denominations()).toEqual(['25.00', '50.00', '75.00']);
  });

  afterEach(() => http.verify());
});

function policy() {
  return {
    card_type: 'purchased',
    card_type_id: 1,
    denominations: ['25.00', '50.00'],
    minimum_amount: '10.00',
    maximum_amount: '500.00',
    expiry_days: 365,
    purchase_refundable: false,
    stacking_enabled: true,
    maximum_cards_per_order: 5,
    reservation_ttl_minutes: 30,
    notify_on_issue: true,
    notify_on_redemption: false,
    notify_before_expiry: true,
    status: 'active',
    status_id: GiftCardPolicyStatus.ACTIVE,
    updated_at: null,
  };
}
