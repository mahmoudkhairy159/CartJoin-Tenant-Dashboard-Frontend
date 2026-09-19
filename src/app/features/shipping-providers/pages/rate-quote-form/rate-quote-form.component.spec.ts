import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { RateQuoteFormComponent } from './rate-quote-form.component';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('RateQuoteFormComponent', () => {
  let fixture: ComponentFixture<RateQuoteFormComponent>;

  function render(): void {
    TestBed.configureTestingModule({
      imports: [RateQuoteFormComponent],
      providers: [
        provideRouter([{ path: 'shipping-rate-quotes', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    signInAsOwner();
    fixture = TestBed.createComponent(RateQuoteFormComponent);
    fixture.detectChanges();
  }

  function shipmentLink(): HTMLAnchorElement | null {
    return fixture.nativeElement.querySelector('[data-testid="rate-quote-shipment-link"] a');
  }

  /** An empty optional shipment offers nothing rather than a link to nowhere. */
  it('offers no shipment link while the field is empty', () => {
    render();

    expect(fixture.componentInstance.shipmentLinkId()).toBeNull();
    expect(shipmentLink()).toBeNull();
  });

  it('links the shipment once a usable id is entered', () => {
    render();

    fixture.componentInstance.form.controls.shipment_id.setValue(31);
    fixture.detectChanges();

    expect(fixture.componentInstance.shipmentLinkId()).toBe(31);
    expect(shipmentLink()?.getAttribute('href')).toBe('/shipments/31');
  });

  /** Zero and fractions address no record, so they stay unlinked. */
  it('ignores a value that cannot address a shipment', () => {
    render();

    fixture.componentInstance.form.controls.shipment_id.setValue(0);
    fixture.detectChanges();
    expect(fixture.componentInstance.shipmentLinkId()).toBeNull();

    fixture.componentInstance.form.controls.shipment_id.setValue(1.5);
    fixture.detectChanges();
    expect(fixture.componentInstance.shipmentLinkId()).toBeNull();
    expect(shipmentLink()).toBeNull();
  });
});
