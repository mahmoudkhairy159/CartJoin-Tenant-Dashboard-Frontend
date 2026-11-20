import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { CreditNoteDetailComponent } from './credit-note-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('CreditNoteDetailComponent', () => {
  let fixture: ComponentFixture<CreditNoteDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [CreditNoteDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: CurrencyLookup,
          useValue: { codeFor: (id: number | null | undefined) => (id === 3 ? 'USD' : undefined) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '12' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '12' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith(['credit-notes.show', 'invoices.show']);
  }

  function expectShow() {
    return http.expectOne((r) => r.url === apiUrl('/credit-notes/12') && r.method === 'GET');
  }

  function expectParentInvoice() {
    return http.expectOne((r) => r.url === apiUrl('/invoices/7') && r.method === 'GET');
  }

  function render(): void {
    fixture = TestBed.createComponent(CreditNoteDetailComponent);
    fixture.detectChanges();
  }

  /** Nothing on the note points anywhere: no source link, no parent read. */
  it('renders the source as plain text when neither source id nor invoice exist', () => {
    setUp();
    render();
    expectShow().flush({
      success: true,
      statusCode: 200,
      data: note({ source_type: null, source_id: null, refund_id: null, invoice_id: null }),
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.nativeElement.textContent).toContain('invoices.emptyValue');
    expect(
      fixture.nativeElement.querySelector('[data-testid="credit-note-source-link"]'),
    ).toBeNull();
    http.verify();
  });

  it('links a refund-sourced note to its refund', () => {
    setUp();
    render();
    expectShow().flush({
      success: true,
      statusCode: 200,
      data: note({ source_type: 'refund', source_id: 55, refund_id: 55 }),
    });
    expectParentInvoice().flush({
      success: true,
      statusCode: 200,
      data: { id: 7, currency_id: null, invoice_number: 'INV-7' },
    });
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector(
      '[data-testid="credit-note-source-link"]',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/refunds/55');
  });

  it('links a cancellation-sourced note to its order', () => {
    setUp();
    render();
    expectShow().flush({
      success: true,
      statusCode: 200,
      data: note({ source_type: 'order_cancellation', source_id: 9, refund_id: null }),
    });
    expectParentInvoice().flush({
      success: true,
      statusCode: 200,
      data: { id: 7, currency_id: null, invoice_number: 'INV-7' },
    });
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector(
      '[data-testid="credit-note-source-link"]',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/orders/9');
    expect(fixture.nativeElement.textContent).toContain('creditNotes.source.orderCancellation');
  });

  /**
   * The payload serializes no `currency_id`, so the parent invoice is read
   * for it — and its code, not the note's absence, is what the money shows.
   */
  it('falls back to the parent invoice currency when the note has none', () => {
    setUp();
    render();
    expectShow().flush({
      success: true,
      statusCode: 200,
      data: note({ source_type: 'refund', source_id: 55, refund_id: 55 }),
    });
    expectParentInvoice().flush({
      success: true,
      statusCode: 200,
      data: { id: 7, currency_id: 3, invoice_number: 'INV-7' },
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.currencyCode()).toBe('USD');
    expect(fixture.nativeElement.textContent).toContain('25.00 USD');
  });

  /**
   * A role may hold `credit-notes.show` without `invoices.show`: the fallback
   * stays quiet and the money renders bare rather than raising a toast.
   */
  it('renders the money bare when the parent invoice read fails', () => {
    setUp();
    render();
    expectShow().flush({
      success: true,
      statusCode: 200,
      data: note({ source_type: 'refund', source_id: 55, refund_id: 55 }),
    });
    expectParentInvoice().flush(
      { success: false, statusCode: 403, message: 'denied' },
      { status: 403, statusText: 'Forbidden' },
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.currencyCode()).toBeUndefined();
    expect(fixture.componentInstance.status()).toBe('ready');
  });
});

function note(
  overrides: Partial<{
    source_type: string | null;
    source_id: number | null;
    refund_id: number | null;
    invoice_id: number | null;
  }>,
): Record<string, unknown> {
  return {
    id: 12,
    tenant_id: 1,
    credit_note_number: 'CN-12',
    invoice_id: 7,
    invoice_number: 'INV-7',
    subtotal: '22.00',
    tax_total: '3.00',
    grand_total: '25.00',
    issued_at: '2026-11-01T09:00:00.000000Z',
    pdf_ready: false,
    created_at: '2026-11-01T09:00:00.000000Z',
    items: [],
    ...overrides,
  };
}
