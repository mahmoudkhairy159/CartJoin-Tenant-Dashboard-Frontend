import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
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

  it('saves the banner placement key and the selected category ID', async () => {
    const component = fixture.componentInstance;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const placement = await loader.getHarness(
      MatSelectHarness.with({ selector: '[data-testid="section-placement-0"]' }),
    );
    await placement.open();
    await placement.clickOptions({ text: 'banners.placement.HOMEPAGE_PROMO' });
    component.setType(1, 'featured_category');
    fixture.detectChanges();

    const request = http.expectOne((r) => r.url === apiUrl('/storefront/home-config/categories'));
    expect(request.request.params.has('tenant_id')).toBe(false);
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        data: [{ id: 42, name: 'Accessories' }],
        pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
      },
    });
    await fixture.whenStable();
    const picker: EntitySelectComponent = fixture.debugElement.query(
      By.directive(EntitySelectComponent),
    ).componentInstance;
    picker.selectOption(picker.options()[0]!);
    fixture.detectChanges();

    expect(picker.searchText()).toBe('Accessories');
    component.submit();
    const write = http.expectOne(
      (r) => r.url === apiUrl('/storefront/home-config') && r.method === 'PUT',
    );
    expect(write.request.body).toEqual({
      home_config: {
        sections: [
          { type: 'banner_placement', placement: 'homepage_promo' },
          { type: 'featured_category', category_id: 42, limit: 8 },
        ],
      },
    });
    write.flush({ success: true, statusCode: 200, data: write.request.body });
  });

  it('shows a required message on a category picker without a selection', () => {
    const component = fixture.componentInstance;
    component.setType(1, 'featured_category');
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === apiUrl('/storefront/home-config/categories'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [],
          pagination: {
            total: 0,
            per_page: 100,
            current_page: 1,
            last_page: 1,
            from: null,
            to: null,
          },
        },
      });

    component.submit();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('#section-category-1-error')?.textContent?.trim()).toBe(
      'validation.required',
    );
    expect(
      host.querySelector('[data-testid="section-category-1"] input')?.getAttribute('aria-invalid'),
    ).toBe('true');
    http.expectNone((r) => r.method === 'PUT');
  });
});
