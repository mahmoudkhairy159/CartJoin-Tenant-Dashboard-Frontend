import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ConfigValueType } from '@domain/enums/config-value-type';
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
    component.setNumber('currency_id', '999');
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
    component.setNumber('currency_id', '4');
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

    fixture.componentInstance.setNumber('currency_id', '4');
    fixture.detectChanges();

    expect(fixture.componentInstance.isDirty()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="store-settings__dirty"]'),
    ).toBeTruthy();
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
