import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { ContentBlockDetailComponent } from './content-block-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const BODY = '<p>Free returns within 14 days.</p>';

describe('ContentBlockDetailComponent', () => {
  let fixture: ComponentFixture<ContentBlockDetailComponent>;
  let http: HttpTestingController;

  function setUp(id = '4'): void {
    TestBed.configureTestingModule({
      imports: [ContentBlockDetailComponent],
      providers: [
        provideRouter([{ path: 'cms/content-blocks', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(ContentBlockDetailComponent);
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
    return http.expectOne((r) => r.url === apiUrl('/cms/content-blocks/4') && r.method === 'GET');
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  it('reads the record from the route id and renders it', () => {
    setUp();
    request().flush(envelope(block()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.key).toBe('returns_note');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('returns_note');
  });

  it('renders the body through the sandboxed content viewer, not innerHTML', () => {
    setUp();
    request().flush(envelope(block()));
    fixture.detectChanges();

    const frame = find('content-viewer-frame') as HTMLIFrameElement | null;
    expect(find('content-block-content')).not.toBeNull();
    expect(frame?.getAttribute('sandbox')).toBe('');
    expect((fixture.nativeElement as HTMLElement).querySelector('p.injected')).toBeNull();
  });

  /**
   * A plain-text block has no meaningful rendered form, so the viewer must
   * stay on source rather than handing the body to a frame.
   */
  it('shows a plain-text block as source, with no preview frame', () => {
    setUp();
    request().flush(envelope({ ...block(), type: ContentBlockType.TEXT }));
    fixture.detectChanges();

    expect(find('content-viewer-frame')).toBeNull();
    expect(find('content-viewer-source-body')?.textContent).toBe(BODY);
  });

  it('opens on Overview and adds a tab per stored locale', () => {
    setUp();
    request().flush(envelope(block()));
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

function block() {
  return {
    id: 4,
    key: 'returns_note',
    type: ContentBlockType.HTML,
    type_label: 'HTML',
    is_active: 1,
    content: BODY,
    translations: {
      en: { content: BODY },
      ar: { content: '<p>إرجاع مجاني خلال ١٤ يومًا.</p>' },
    },
    created_at: '2026-01-05T10:00:00+00:00',
    updated_at: '2026-01-06T10:00:00+00:00',
  };
}
