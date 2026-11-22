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
    http.expectOne(apiUrl('/storefront/home-config/editor')).flush(
      { success: false, statusCode: 404 }, { status: 404, statusText: 'Not Found' },
    );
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

  it('saves and publishes a localized layout in separate revision-checked writes', () => {
    const component = fixture.componentInstance;
    const state = {
      home_config: { sections: [{ type: 'featured_products', limit: 8 }] },
      published_home_config: { sections: [] },
      preview_url: null,
      preview_tenant_key: 'tenant-preview-key',
      revision: 3,
    };
    component.reload();
    http.expectOne(apiUrl('/storefront/home-config/editor')).flush({ success: true, data: state });

    component.setLocalizedLabel(0, 'ar', 'مختارات المتجر');
    component.submit();
    const draft = http.expectOne(apiUrl('/storefront/home-config/draft'));
    expect(draft.request.method).toBe('PUT');
    expect(draft.request.body).toEqual({
      revision: 3,
      home_config: { sections: [{ type: 'featured_products', labels: { ar: 'مختارات المتجر' }, limit: 8 }] },
    });
    http.expectNone(apiUrl('/storefront/home-config/publish'));
    draft.flush({ success: true, data: { ...state, home_config: draft.request.body.home_config, revision: 4 } });

    component.publish();
    const publish = http.expectOne(apiUrl('/storefront/home-config/publish'));
    expect(publish.request.body).toEqual({ revision: 4 });
    publish.flush({
      success: true,
      data: { ...state, home_config: draft.request.body.home_config, published_home_config: draft.request.body.home_config, revision: 5 },
    });
    expect(component.canPublish()).toBe(false);
  });

  it('restores a prior publication into the draft without publishing it', () => {
    const component = fixture.componentInstance;
    const state = {
      home_config: { sections: [] },
      published_home_config: { sections: [] },
      preview_url: null,
      preview_tenant_key: 'tenant-preview-key',
      revision: 7,
    };
    component.reload();
    http.expectOne(apiUrl('/storefront/home-config/editor')).flush({ success: true, data: state });

    component.restore(6);
    const restore = http.expectOne(apiUrl('/storefront/home-config/revisions/6/restore'));
    expect(restore.request.body).toEqual({ revision: 7 });
    restore.flush({
      success: true,
      data: { ...state, home_config: { sections: [{ type: 'featured_products', limit: 4 }] }, revision: 8 },
    });
    expect(component.sections()).toEqual([{ type: 'featured_products', limit: 4 }]);
    expect(component.canPublish()).toBe(true);
    http.expectNone(apiUrl('/storefront/home-config/publish'));
  });

  it('sends the localized saved draft only to the storefront that acknowledges the preview', () => {
    const component = fixture.componentInstance;
    const storefront = 'https://store.example';
    const tenantKey = 'tenant-preview-key';
    const popup = { postMessage: vi.fn(), close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    try {
      component.reload();
      http.expectOne(apiUrl('/storefront/home-config/editor')).flush({ success: true, data: {
        home_config: { sections: [] }, published_home_config: null, revision: 4,
        preview_url: storefront, preview_tenant_key: tenantKey,
      } });
      component.previewLocale.set('ar');
      component.previewMobile.set(true);
      component.preview();
      const [url, , features] = open.mock.calls[0] ?? [];
      const location = new URL(String(url));
      expect(location.origin).toBe(storefront);
      expect(location.searchParams.get('previewArea')).toBe('home');
      expect(location.searchParams.get('previewLocale')).toBe('ar');
      expect(features).toContain('width=390');
      const nonce = location.searchParams.get('designPreview');
      const request = http.expectOne(apiUrl('/storefront/home-config/preview?revision=4'));
      expect(request.request.headers.get('Accept-Language')).toBe('ar');
      const home = { sections: [], uses_custom_layout: false };
      request.flush({ success: true, data: home });
      expect(popup.postMessage).not.toHaveBeenCalled();

      function dispatch(type: string, origin: string) {
        const event = new MessageEvent('message', { origin, data: { type, nonce, tenantKey } });
        Object.defineProperty(event, 'source', { value: popup });
        window.dispatchEvent(event);
      }

      dispatch('cartjoin:design-preview:ready', 'https://other.example');
      expect(popup.postMessage).not.toHaveBeenCalled();
      dispatch('cartjoin:design-preview:ready', storefront);
      expect(popup.postMessage).toHaveBeenCalledExactlyOnceWith({
        type: 'cartjoin:design-preview:apply', nonce, tenantKey, home,
      }, storefront);
      dispatch('cartjoin:design-preview:applied', storefront);
      expect(component.previewPending()).toBe(false);
      expect(popup.close).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
    }
  });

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
