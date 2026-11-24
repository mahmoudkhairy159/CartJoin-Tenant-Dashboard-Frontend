import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { FaqCategoryDetailComponent } from './faq-category-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('FaqCategoryDetailComponent', () => {
  let fixture: ComponentFixture<FaqCategoryDetailComponent>;
  let http: HttpTestingController;

  function setUp(id = '3'): void {
    TestBed.configureTestingModule({
      imports: [FaqCategoryDetailComponent],
      providers: [
        provideRouter([{ path: 'faq-categories', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(FaqCategoryDetailComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush(envelope(null));
        }
      });
    http.verify();
  });

  function request() {
    return http.expectOne((r) => r.url === apiUrl('/faq-categories/3/preview') && r.method === 'GET');
  }

  it('reads the record from the route id and renders it', () => {
    setUp();
    request().flush(envelope(category()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.slug).toBe('returns');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Returns');
  });

  /**
   * The reason this screen exists: `show` is the only route that returns the
   * full translations bundle. The list row carries the current locale alone.
   */
  it('renders the stored translation for each locale', () => {
    setUp();
    request().flush(envelope(category()));
    fixture.detectChanges();

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-en',
      'locale-ar',
    ]);
    expect(fixture.componentInstance.field('ar', 'name')).toBe('الإرجاع');
    expect(fixture.componentInstance.direction('ar')).toBe('rtl');
  });

  it('renders the not-found state for a 404', () => {
    setUp();
    request().flush(
      { success: false, statusCode: 404, message: 'Not found.' },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-not-found-state'),
    ).not.toBeNull();
  });

  it('refuses a non-numeric id without calling the API', () => {
    setUp('not-a-number');

    http.expectNone(() => true);
    expect(fixture.componentInstance.status()).toBe('not-found');
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function category() {
  return {
    id: 3,
    name: 'Returns',
    slug: 'returns',
    sort_order: 2,
    is_active: 1,
    faqs_count: 5,
    translations: {
      en: { name: 'Returns', slug: 'returns' },
      ar: { name: 'الإرجاع', slug: 'returns-ar' },
    },
    created_at: '2026-01-05T10:00:00+00:00',
    updated_at: '2026-01-06T10:00:00+00:00',
  };
}
