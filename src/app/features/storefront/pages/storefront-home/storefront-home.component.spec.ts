import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { StorefrontHomeComponent } from './storefront-home.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('StorefrontHomeComponent', () => {
  let fixture: ComponentFixture<StorefrontHomeComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StorefrontHomeComponent],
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

    fixture = TestBed.createComponent(StorefrontHomeComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/storefront/home-config'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          home_config: {
            sections: [
              { type: 'banner_placement', placement: 'hero' },
              { type: 'featured_products', limit: 8 },
            ],
          },
        },
      });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /**
   * This screen has no `FormGroup`, so the 422 keys —
   * `home_config.sections.*.limit` per `UpdateHomeConfigRequest` — are parsed
   * by index. Before this they reached only the page alert.
   */
  it('marks the named section field when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/storefront/home-config') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: {
            'home_config.sections.1.limit': ['The limit may not be greater than 48.'],
          },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.sectionError(1, 'limit')).toBe('The limit may not be greater than 48.');
    expect(component.sectionError(0, 'limit')).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="section-limit-1-error"]')
        ?.textContent?.trim(),
    ).toBe('The limit may not be greater than 48.');
  });

  /** A wrapper-level refusal names no section, so it stays in the summary. */
  it('leaves a home_config-level refusal to the page summary', () => {
    const component = fixture.componentInstance;
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/storefront/home-config') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The home config field is required.',
          errors: { home_config: ['The home config field is required.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.sectionError(0, 'type')).toBeNull();
    expect(component.formError()).toBe('The home config field is required.');
  });
});
