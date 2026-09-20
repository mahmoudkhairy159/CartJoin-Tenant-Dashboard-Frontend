import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { entityCommands } from '@shared/utils/entity-destinations';
import { SeoMetaComponent, seoEntityDestination } from './seo-meta.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('seoEntityDestination', () => {
  it('resolves the three entity types that have a detail screen', () => {
    expect(seoEntityDestination(SeoEntityType.PRODUCT)).toBe('product');
    expect(seoEntityDestination(SeoEntityType.CATEGORY)).toBe('category');
    expect(seoEntityDestination(SeoEntityType.BRAND)).toBe('brand');
  });

  /** A CMS page has an edit form and no detail route, so it stays text. */
  it('resolves to nothing for a page', () => {
    expect(seoEntityDestination(SeoEntityType.PAGE)).toBeNull();
  });

  it('addresses the record by the id the lookup used', () => {
    expect(entityCommands('product', 12)).toEqual(['/products', 12]);
    expect(entityCommands('product', null)).toBeNull();
  });
});

describe('SeoMetaComponent', () => {
  let fixture: ComponentFixture<SeoMetaComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SeoMetaComponent],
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

    fixture = TestBed.createComponent(SeoMetaComponent);
    fixture.detectChanges();

    fixture.componentInstance.lookupForm.setValue({
      entity_type: SeoEntityType.PRODUCT,
      entity_id: 7,
    });
    fixture.componentInstance.load();
    http
      .expectOne((r) => r.url === apiUrl('/seo/meta/product/7'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          entity_type: 'product',
          entity_id: 7,
          override_id: null,
          title: 'A product',
          description: '',
          keywords: '',
          og_image: '',
          canonical_url: '',
          noindex: false,
        },
      });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /**
   * `canonical_url` is a real `UpdateSeoMetaRequest` key. Before this a 422
   * reached only the page alert and no control was marked.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.form.controls.canonical_url.setValue('not a url');
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/seo/meta/product/7') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { canonical_url: ['The canonical url must be a valid URL.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.form.controls.canonical_url.hasError('api')).toBe(true);
    expect(component.controlError('canonical_url')).toBe('The canonical url must be a valid URL.');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="meta-canonical-error"]')
        ?.textContent?.trim(),
    ).toBe('The canonical url must be a valid URL.');
  });

  /** The route now carries `unsavedChangesGuard`; the guard asks this. */
  it('reports unsaved changes once the override editor is edited', () => {
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    fixture.componentInstance.form.controls.title.setValue('Changed');
    fixture.componentInstance.form.controls.title.markAsDirty();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });
});
