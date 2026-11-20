import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { GiftCardIssueComponent } from './gift-card-issue.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('GiftCardIssueComponent', () => {
  let fixture: ComponentFixture<GiftCardIssueComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [GiftCardIssueComponent],
      providers: [
        provideRouter([
          { path: 'gift-cards', children: [] },
          { path: 'gift-cards/:publicId', children: [] },
        ]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(GiftCardIssueComponent);
    fixture.detectChanges();
  }

  function fillRequired(): void {
    fixture.componentInstance.form.patchValue({
      amount: '50.00',
      currency_id: 1,
      reason: 'Delivery delay',
      owner_user_id: 12,
    });
  }

  function expectIssue() {
    return http.expectOne((r) => r.url === apiUrl('/gift-cards') && r.method === 'POST');
  }

  it('sends a string amount, a reason and no tenant', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = expectIssue().request.body as Record<string, unknown>;
    expect(body['amount']).toBe('50.00');
    expect(body['reason']).toBe('Delivery delay');
    expect(body['currency_id']).toBe(1);
    expect(body['owner_user_id']).toBe(12);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /**
   * The reason this spec exists. A timeout followed by a retry must not issue
   * a second card, so the token is minted once per submission — not per
   * attempt.
   */
  it('reuses the same idempotency key when a failed submission is retried', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();
    const first = expectIssue();
    const firstKey = (first.request.body as Record<string, unknown>)['idempotency_key'];
    first.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    fixture.componentInstance.submit();
    const second = expectIssue();
    const secondKey = (second.request.body as Record<string, unknown>)['idempotency_key'];

    expect(typeof firstKey).toBe('string');
    expect(secondKey).toBe(firstKey);
  });

  /** The old token belongs to the card just issued and must never be reused. */
  it('mints a fresh key after a successful issue', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();
    const first = expectIssue();
    const firstKey = (first.request.body as Record<string, unknown>)['idempotency_key'];
    first.flush({ success: true, statusCode: 201, data: card() });

    fillRequired();
    fixture.componentInstance.submit();
    const second = expectIssue();
    const secondKey = (second.request.body as Record<string, unknown>)['idempotency_key'];

    expect(secondKey).not.toBe(firstKey);
  });

  /** Blank optional recipient fields are `null`, not empty strings. */
  it('sends untouched recipient fields as null', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = expectIssue().request.body as Record<string, unknown>;
    expect(body['recipient_email']).toBeNull();
    expect(body['recipient_name']).toBeNull();
    expect(body['gift_message']).toBeNull();
  });

  it('requires an email or an existing customer account', () => {
    setUp();
    render();
    fillRequired();
    fixture.componentInstance.form.controls.owner_user_id.setValue(null);

    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/gift-cards') && r.method === 'POST');
    expect(fixture.componentInstance.formError()).toBe('giftCardApprovals.recipientRequired');
  });

  it('refuses to submit without a reason', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({ amount: '50.00', currency_id: 1 });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/gift-cards') && r.method === 'POST');
  });

  // No `http.verify()`: the currency picker fetches its dropdown feed as soon
  // as it renders, and that is not what any of these tests is about.
});

function card() {
  return {
    public_id: '5b6f1c3e-6a1d-4f0e-9a5b-2f9a1c8d7e6f',
    type: 'compensatory',
    type_id: 2,
    masked_code: '****1234',
    initial_balance: '50.00',
    current_balance: '50.00',
    currency_id: 1,
    status: 'active',
    status_id: 3,
    owner_user_id: null,
    created_at: null,
  };
}
