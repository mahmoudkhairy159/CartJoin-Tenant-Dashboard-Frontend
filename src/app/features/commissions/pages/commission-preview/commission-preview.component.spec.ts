import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionPreviewComponent } from './commission-preview.component';

describe('CommissionPreviewComponent', () => {
  it('renders the fee, base, and rate terms returned by the nested preview API', () => {
    TestBed.configureTestingModule({
      imports: [CommissionPreviewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    signInAsOwner();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CommissionPreviewComponent);
    const preview = fixture.componentInstance;
    preview.previewForm.patchValue({
      vendor_id: 4,
      currency_id: 6,
      amount: '100.00',
      as_of: '2099-11-01T00:00',
    });

    preview.runPreview();
    const request = http.expectOne((req) => req.url === apiUrl('/commissions/preview'));
    expect(request.request.params.get('as_of')).toBe('2099-11-01T00:00:00Z');
    request.flush({
      success: true,
      data: {
        commission: { amount: '10.50' },
        base: { base: '100.00' },
        resolution: {
          type: 'percentage',
          value: '8.50',
          fixed_amount: '2.00',
          currency_id: 6,
          source: 'vendor_rule',
          as_of: '2099-11-01T00:00:00Z',
        },
        non_binding: true,
      },
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector(
      '[data-testid="commission-preview-result"]',
    ).textContent;
    expect(text).toContain('10.50');
    expect(text).toContain('100.00');
    expect(text).toContain('2.00');
    expect(text).toContain('2099-11-01 00:00:00');
  });
});
