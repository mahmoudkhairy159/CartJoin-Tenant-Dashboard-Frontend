import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SeoEntityType } from '@domain/enums/seo-entity-type';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { entityCommands } from '@shared/utils/entity-destinations';
import { SeoMetaComponent, seoEntityDestination } from './seo-meta.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('seoEntityDestination', () => {
  it('resolves every supported entity to its detail screen', () => {
    expect(seoEntityDestination(SeoEntityType.PRODUCT)).toBe('product');
    expect(seoEntityDestination(SeoEntityType.CATEGORY)).toBe('category');
    expect(seoEntityDestination(SeoEntityType.BRAND)).toBe('brand');
    expect(seoEntityDestination(SeoEntityType.PAGE)).toBe('cms-page');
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
    flushEntities('product', 7, 'A product');

    fixture.componentInstance.lookupForm.setValue({
      entity_type: SeoEntityType.PRODUCT,
      entity_id: 7,
      locale: 'en',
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

  it('clears the previous selection and uses the list for the selected entity type', () => {
    const component = fixture.componentInstance;
    const cases = [
      { type: SeoEntityType.CATEGORY, slug: 'category', name: 'Accessories' },
      { type: SeoEntityType.PAGE, slug: 'page', name: 'About us' },
      { type: SeoEntityType.BRAND, slug: 'brand', name: 'Acme' },
    ];

    for (const { type, slug, name } of cases) {
      component.lookupForm.controls.entity_type.setValue(type);
      fixture.detectChanges();
      flushEntities(slug, 7, name);

      const picker = fixture.debugElement.query(By.directive(EntitySelectComponent))
        .componentInstance as EntitySelectComponent;
      expect(component.lookupForm.controls.entity_id.value).toBeNull();
      expect(picker.searchText()).toBe('');
      expect(picker.options()).toEqual([{ id: 7, name }]);

      picker.selectOption({ id: 7, name });
      expect(component.lookupForm.controls.entity_id.value).toBe(7);
    }

    component.load();
    http.expectOne((request) => request.url === apiUrl('/seo/meta/brand/7')).flush({
      success: true,
      statusCode: 200,
      data: { entity_type: 'brand', entity_id: 7, override_id: null },
    });
    expect(component.metaSubject()?.label).toBe('Acme');
  });

  it('saves metadata to the opened record after the lookup selection changes', () => {
    const component = fixture.componentInstance;
    component.lookupForm.controls.entity_type.setValue(SeoEntityType.CATEGORY);
    fixture.detectChanges();
    flushEntities('category', 11, 'Accessories');
    const picker = fixture.debugElement.query(By.directive(EntitySelectComponent))
      .componentInstance as EntitySelectComponent;
    picker.selectOption({ id: 11, name: 'Accessories' });

    component.form.controls.title.setValue('Edited product title');
    component.lookupForm.controls.locale.setValue('ar');
    component.submit();

    const update = http.expectOne((request) =>
      request.url === apiUrl('/seo/meta/product/7') && request.method === 'PUT',
    );
    expect(update.request.params.get('locale')).toBe('en');
    expect(update.request.body).toMatchObject({ description: null, canonical_url: null, noindex: null });
    expect(update.request.body.title).toBe('Edited product title');
    update.flush({
      success: true,
      statusCode: 200,
      data: { entity_type: 'product', entity_id: 7, title: 'Edited product title' },
    });
  });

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

  function flushEntities(type: string, id: number, name: string): void {
    http
      .expectOne((r) => r.url === apiUrl(`/seo/meta/entities/${type}`))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [{ id, name }],
          pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
        },
      });
  }
});
