import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { FaqDetailComponent } from './faq-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

/** Rich text, because the list column can only carry the question. */
const ANSWER = '<p>Within <strong>14 days</strong> of delivery.</p>';

describe('FaqDetailComponent', () => {
  let fixture: ComponentFixture<FaqDetailComponent>;
  let http: HttpTestingController;

  function setUp(id = '9'): void {
    TestBed.configureTestingModule({
      imports: [FaqDetailComponent],
      providers: [
        provideRouter([{ path: 'faqs', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(FaqDetailComponent);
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
    return http.expectOne((r) => r.url === apiUrl('/faqs/9/preview') && r.method === 'GET');
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  it('reads the record from the route id and renders it', () => {
    setUp();
    request().flush(envelope(faq()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.id).toBe(9);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('How long do I have');
  });

  it('renders the answer through the sandboxed content viewer, not innerHTML', () => {
    setUp();
    request().flush(envelope(faq()));
    fixture.detectChanges();

    const frame = find('content-viewer-frame') as HTMLIFrameElement | null;
    expect(find('faq-answer')).not.toBeNull();
    expect(frame?.getAttribute('sandbox')).toBe('');
    // The markup never becomes live DOM in the dashboard's own document.
    expect((fixture.nativeElement as HTMLElement).querySelector('strong')).toBeNull();
  });

  it('opens on Overview and adds a tab per stored locale', () => {
    setUp();
    request().flush(envelope(faq()));
    fixture.detectChanges();

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-en',
      'locale-ar',
    ]);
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

function faq() {
  return {
    id: 9,
    faq_category_id: 3,
    question: 'How long do I have to return an item?',
    answer: ANSWER,
    sort_order: 1,
    is_active: 1,
    translations: {
      en: { question: 'How long do I have to return an item?', answer: ANSWER },
      ar: { question: 'كم من الوقت لدي لإرجاع منتج؟', answer: '<p>خلال ١٤ يومًا.</p>' },
    },
    created_at: '2026-01-05T10:00:00+00:00',
    updated_at: '2026-01-06T10:00:00+00:00',
  };
}
