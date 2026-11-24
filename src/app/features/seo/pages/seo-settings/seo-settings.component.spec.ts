import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SeoSettingsComponent } from './seo-settings.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('SeoSettingsComponent', () => {
  let fixture: ComponentFixture<SeoSettingsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SeoSettingsComponent],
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

    fixture = TestBed.createComponent(SeoSettingsComponent);
    fixture.detectChanges();
    http.expectOne(apiUrl('/seo/sitemap/status')).flush({
      success: true,
      statusCode: 200,
      data: { last_generated_at: null, sitemap_url: 'https://example.test/sitemap.xml' },
    });
    http
      .expectOne((r) => r.url === apiUrl('/seo/settings'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          seo_google_analytics_id: 'UA-1',
          seo_google_tag_manager_id: '',
          seo_facebook_pixel_id: '',
          seo_robots_custom: '',
          seo_noindex_out_of_stock: false,
          seo_sitemap_change_frequency: 'weekly',
        },
      });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('labels compatibility-only controls while preserving the saved values', () => {
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('label[for="seo-ga"]')?.textContent).toContain('seo.settings.hints.savedInactive');
    expect(host.querySelector('label[for="seo-robots"]')?.textContent).not.toContain('seo.settings.hints.savedInactive');
    expect(fixture.componentInstance.form.controls.seo_google_analytics_id.value).toBe('UA-1');
  });

  /**
   * Before this, a 422 reached only the page-level alert and no control was
   * marked, so the operator was told "something was wrong" and had to guess.
   * `seo_google_analytics_id` is a real `UpdateSeoSettingsRequest` key.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.form.controls.seo_google_analytics_id.setValue('bad');
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/seo/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { seo_google_analytics_id: ['The tracking id is not valid.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.form.controls.seo_google_analytics_id.hasError('api')).toBe(true);
    expect(component.controlError('seo_google_analytics_id')).toBe('The tracking id is not valid.');
    expect(
      fixture.nativeElement.querySelector('[data-testid="seo-ga-error"]')?.textContent?.trim(),
    ).toBe('The tracking id is not valid.');
  });
});
