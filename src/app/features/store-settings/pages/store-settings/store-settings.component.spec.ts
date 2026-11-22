import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ConfigValueType } from '@domain/enums/config-value-type';
import { GeoLookupService } from '@features/geo/services/geo-lookup.service';
import { StoreSettingsApiService } from '../../services/store-settings-api.service';
import { StoreSettingsComponent } from './store-settings.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('StoreSettingsComponent', () => {
  let fixture: ComponentFixture<StoreSettingsComponent>;
  let http: HttpTestingController;

  function setUp(settings: Record<string, unknown>): void {
    TestBed.configureTestingModule({
      imports: [StoreSettingsComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const geo = TestBed.inject(GeoLookupService);
    vi.spyOn(TestBed.inject(StoreSettingsApiService), 'currencyOptions')
      .mockReturnValue(of(options(3, 'Egyptian Pound')));
    vi.spyOn(geo, 'countries').mockReturnValue(of(options(65, 'Egypt')));
    vi.spyOn(geo, 'states').mockReturnValue(of(options(6, 'Cairo Governorate')));
    vi.spyOn(geo, 'cities').mockReturnValue(of(options(77, 'Cairo')));
    signInAsOwner();

    fixture = TestBed.createComponent(StoreSettingsComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/settings'))
      .flush({
        success: true,
        statusCode: 200,
        data: { tenant_id: 1, settings },
      });
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('links permitted staff to the storefront guest checkout editor instead of rendering a second switch', () => {
    setUp({
      allow_guest_checkout: {
        value: true,
        type: ConfigValueType.BOOLEAN,
        display_name: 'Allow Guest Checkout',
        writable: true,
      },
    });

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[data-testid="setting-allow_guest_checkout"]')).toBeNull();
    expect(host.querySelector('a[href="/storefront/settings"]')?.textContent?.trim())
      .toBe('storeSettings.guestCheckoutLink');
  });

  /**
   * `UpdateTenantSettingRequest` keys its 422 by the setting key itself —
   * which is exactly how the controls here are keyed. Before this the refusal
   * reached only the summary and no field was marked.
   */
  it('marks the named setting when the server answers 422', () => {
    setUp({
      currency_id: {
        value: 3,
        type: ConfigValueType.NUMBER,
        display_name: 'Currency',
        writable: true,
      },
    });

    const component = fixture.componentInstance;
    component.setRelation('currency_id', 999);
    component.save();

    http
      .expectOne((r) => r.url === apiUrl('/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { currency_id: ['The selected currency is invalid.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.fieldError('currency_id')).toBe('The selected currency is invalid.');
    // Nothing was left over, so the summary stays quiet rather than repeating it.
    expect(component.formError()).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="setting-currency_id-error"]')
        ?.textContent?.trim(),
    ).toBe('The selected currency is invalid.');
  });

  /** `empty-payload` has no key at all, so it must still reach the summary. */
  it('keeps an unkeyed refusal in the page summary', () => {
    setUp({
      currency_id: {
        value: 3,
        type: ConfigValueType.NUMBER,
        display_name: 'Currency',
        writable: true,
      },
    });

    const component = fixture.componentInstance;
    component.setRelation('currency_id', 4);
    component.save();

    http
      .expectOne((r) => r.url === apiUrl('/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'Nothing to update.',
          errors: { settings: ['Nothing to update.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.fieldError('currency_id')).toBeNull();
    expect(component.formError()).toBe('Nothing to update.');
  });

  /** The screen's only sign that a save is owed. */
  it('flags unsaved changes once a setting is edited', () => {
    setUp({
      currency_id: {
        value: 3,
        type: ConfigValueType.NUMBER,
        display_name: 'Currency',
        writable: true,
      },
    });

    expect(fixture.componentInstance.isDirty()).toBe(false);

    fixture.componentInstance.setRelation('currency_id', 4);
    fixture.detectChanges();

    expect(fixture.componentInstance.isDirty()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="store-settings__dirty"]'),
    ).toBeTruthy();
  });

  it('restores saved relation names and clears the state and city when country is cleared', async () => {
    const setting = (value: number, display_name: string) => ({
      value, display_name, type: ConfigValueType.NUMBER, writable: true,
    });
    setUp({
      currency_id: setting(3, 'Currency'),
      shipping_origin_country_id: setting(65, 'Shipping Origin Country'),
      shipping_origin_state_id: setting(6, 'Shipping Origin State'),
      shipping_origin_city_id: setting(77, 'Shipping Origin City'),
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const input = (key: string): HTMLInputElement =>
      fixture.nativeElement.querySelector(`[data-testid="setting-${key}"] input`);
    expect(input('currency_id').value).toBe('Egyptian Pound');
    expect(input('shipping_origin_country_id').value).toBe('Egypt');
    expect(input('shipping_origin_state_id').value).toBe('Cairo Governorate');
    expect(input('shipping_origin_city_id').value).toBe('Cairo');
    const geo = TestBed.inject(GeoLookupService);
    expect(geo.states).toHaveBeenCalledWith(expect.objectContaining({ countryId: 65 }));
    expect(geo.cities).toHaveBeenCalledWith(expect.objectContaining({ countryId: 65, stateId: 6 }));

    const component = fixture.componentInstance;
    component.setRelation('shipping_origin_country_id', null);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input('shipping_origin_state_id').disabled).toBe(true);
    expect(input('shipping_origin_city_id').disabled).toBe(true);

    component.save();
    const request = http.expectOne((r) => r.url === apiUrl('/settings') && r.method === 'PUT');
    expect(request.request.body).toEqual({
      shipping_origin_country_id: null,
      shipping_origin_state_id: null,
      shipping_origin_city_id: null,
    });
    request.flush({ success: false, statusCode: 422 }, { status: 422, statusText: 'Unprocessable Content' });
  });

  /** A role can be handed nothing writable at all; that is a state, not a blank. */
  it('renders an empty state when no setting is writable', () => {
    setUp({
      timezone: {
        value: 'UTC',
        type: ConfigValueType.STRING,
        display_name: 'Timezone',
        writable: false,
      },
    });

    expect(fixture.componentInstance.writableRows().length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('storeSettings.empty.title');
  });
});

function options(id: number, name: string) {
  return {
    items: [{ id, name }],
    pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
  };
}
