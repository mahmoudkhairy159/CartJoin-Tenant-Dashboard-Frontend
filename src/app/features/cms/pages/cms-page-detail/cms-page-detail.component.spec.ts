import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPageDetailComponent } from './cms-page-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

/**
 * A body that is markup, because the point of this screen is that the list
 * cannot show one: `contentExcerpt` strips every tag down to 120 characters.
 */
const BODY = '<h2>Delivery</h2><p>We ship on Sundays.</p>';

describe('CmsPageDetailComponent', () => {
  let fixture: ComponentFixture<CmsPageDetailComponent>;
  let http: HttpTestingController;

  function setUp(id = '7'): void {
    TestBed.configureTestingModule({
      imports: [CmsPageDetailComponent],
      providers: [
        provideRouter([{ path: 'cms/pages', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(CmsPageDetailComponent);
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
    return http.expectOne((r) => r.url === apiUrl('/cms/pages/7') && r.method === 'GET');
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  it('reads the record from the route id and renders it', () => {
    setUp();
    request().flush(envelope(page()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.id).toBe(7);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Delivery policy');
  });

  /** The whole reason the screen exists: the list can only show an excerpt. */
  it('renders the body through the sandboxed content viewer, not innerHTML', () => {
    setUp();
    request().flush(envelope(page()));
    fixture.detectChanges();

    const frame = find('content-viewer-frame') as HTMLIFrameElement | null;
    expect(find('cms-page-content')).not.toBeNull();
    expect(frame).not.toBeNull();
    expect(frame?.hasAttribute('sandbox')).toBe(true);
    expect(frame?.getAttribute('sandbox')).toBe('');
    // The markup reaches the frame as a sanitized srcdoc, never as live DOM
    // in the dashboard's own document.
    expect((fixture.nativeElement as HTMLElement).querySelector('h2')).toBeNull();
  });

  /** One tab per locale the payload carries — and only those. */
  it('opens on Overview and adds a tab per stored locale', () => {
    setUp();
    request().flush(envelope(page()));
    fixture.detectChanges();

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-en',
      'locale-ar',
    ]);
  });

  it('offers only the transitions the status machine allows', () => {
    setUp();
    request().flush(envelope({ ...page(), status: CmsPageStatus.PUBLISHED }));
    fixture.detectChanges();

    const current = fixture.componentInstance.record()!;
    expect(fixture.componentInstance.canPublish(current)).toBe(false);
    expect(fixture.componentInstance.canArchive(current)).toBe(true);
    expect(fixture.componentInstance.canRestore(current)).toBe(false);
  });

  /** 404 is "not found", never a session error — CLAUDE.md hard rule 2. */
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

function page() {
  return {
    id: 7,
    slug: 'delivery-policy',
    status: CmsPageStatus.DRAFT,
    status_label: 'Draft',
    published_at: null,
    sort_order: 3,
    title: 'Delivery policy',
    content: BODY,
    meta_title: 'Delivery',
    meta_description: 'How we ship.',
    media: [],
    translations: {
      en: { title: 'Delivery policy', slug: 'delivery-policy', content: BODY },
      ar: { title: 'سياسة التوصيل', slug: 'delivery-policy-ar', content: '<p>نشحن الأحد.</p>' },
    },
    created_at: '2026-01-05T10:00:00+00:00',
    updated_at: '2026-01-06T10:00:00+00:00',
  };
}
