import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { ProductPricesApiService } from '../../services/product-prices-api.service';
import { ProductPriceFormComponent } from './product-price-form.component';

describe('ProductPriceFormComponent', () => {
  it('requires an unsigned price string with at most two decimal places', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ProductPricesApiService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: I18nService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(ProductPriceFormComponent);
    const price = fixture.componentInstance.form.controls.price;

    expect(price.hasError('required')).toBe(true);
    for (const value of ['0', '0.00', '19.9', '19.90']) {
      price.setValue(value);
      expect(price.valid).toBe(true);
      expect(price.value).toBe(value);
    }
    for (const value of ['-1', '1.234', '1e2', '1,000']) {
      price.setValue(value);
      expect(price.hasError('pattern')).toBe(true);
    }
  });
});
