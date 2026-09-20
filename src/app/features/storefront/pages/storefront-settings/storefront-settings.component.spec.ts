import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { StorefrontSettingsComponent } from './storefront-settings.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('StorefrontSettingsComponent', () => {
  let fixture: ComponentFixture<StorefrontSettingsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StorefrontSettingsComponent],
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

    fixture = TestBed.createComponent(StorefrontSettingsComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/storefront/settings'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          announcement_bar_enabled: false,
          announcement_bar_text: '',
          announcement_bar_url: '',
          maintenance_mode: false,
          maintenance_message: '',
          cookie_consent_enabled: false,
          footer_copyright_text: '',
          custom_css: '',
          social_links: null,
        },
      });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /**
   * `announcement_bar_url` is a real `UpdateStorefrontSettingsRequest` key.
   * Before this a 422 reached only the page alert and no control was marked.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.form.controls.announcement_bar_url.setValue('x'.repeat(10));
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { announcement_bar_url: ['The announcement bar url is too long.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.form.controls.announcement_bar_url.hasError('api')).toBe(true);
    expect(component.controlError('announcement_bar_url')).toBe(
      'The announcement bar url is too long.',
    );
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="announcement-url-error"]')
        ?.textContent?.trim(),
    ).toBe('The announcement bar url is too long.');
  });

  /**
   * The social-links lines are parsed client-side, and that refusal belongs on
   * the box it is about — not only at the top of the page.
   */
  it('marks the social links box when the lines are not key=value', () => {
    const component = fixture.componentInstance;
    component.form.controls.social_links.setValue('facebook');
    component.submit();

    expect(component.busy()).toBe(false);
    expect(component.controlError('social_links')).toBe('storefront.settings.errors.socialLinks');
  });
});
