import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { NavigationMenuDetailComponent } from './navigation-menu-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('NavigationMenuDetailComponent', () => {
  let fixture: ComponentFixture<NavigationMenuDetailComponent>;
  let http: HttpTestingController;

  function setUp(id = '2'): void {
    TestBed.configureTestingModule({
      imports: [NavigationMenuDetailComponent],
      providers: [
        provideRouter([{ path: 'cms/navigation-menus', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(NavigationMenuDetailComponent);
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
    return http.expectOne((r) => r.url === apiUrl('/cms/navigation-menus/2') && r.method === 'GET');
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  it('reads the record from the route id and renders it', () => {
    setUp();
    request().flush(envelope(menu()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.location).toBe('header');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Main menu');
  });

  /**
   * The body of this screen. `show` is the only route that resolves an item's
   * link target — the index serialises the raw `(entity_type, entity_id)`.
   */
  it('renders the items with their resolved link targets', () => {
    setUp();
    request().flush(envelope(menu()));
    fixture.detectChanges();

    expect(fixture.componentInstance.items().length).toBe(2);
    const items = find('navigation-menu-items');
    expect(items).not.toBeNull();
    expect(items?.textContent).toContain('Delivery');
    expect(items?.textContent).toContain('delivery-policy');
    expect(items?.textContent).toContain('https://example.test/help');
  });

  it('says so plainly when the menu has no items', () => {
    setUp();
    request().flush(envelope({ ...menu(), items: [] }));
    fixture.detectChanges();

    expect(find('navigation-menu-items')).toBeNull();
    expect(find('navigation-menu-items-empty')).not.toBeNull();
  });

  it('opens on Overview and adds a tab per stored locale', () => {
    setUp();
    request().flush(envelope(menu()));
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

function menu() {
  return {
    id: 2,
    location: 'header',
    is_active: 1,
    name: 'Main menu',
    slug: 'main-menu',
    items: [
      {
        id: 11,
        parent_id: null,
        label: 'Delivery',
        sort_order: 1,
        target: '_self',
        is_active: 1,
        link_type: NavigationMenuItemLinkType.CMS_PAGE,
        link_type_label: 'Page',
        entity_type: NavigationMenuItemLinkType.CMS_PAGE,
        entity_id: 7,
        url: null,
        link_target: 'delivery-policy',
      },
      {
        id: 12,
        parent_id: 11,
        label: 'Help',
        sort_order: 2,
        target: '_blank',
        is_active: 0,
        link_type: NavigationMenuItemLinkType.EXTERNAL,
        link_type_label: 'External link',
        entity_type: null,
        entity_id: null,
        url: 'https://example.test/help',
        link_target: 'https://example.test/help',
      },
    ],
    translations: {
      en: { name: 'Main menu', slug: 'main-menu' },
      ar: { name: 'القائمة الرئيسية', slug: 'main-menu-ar' },
    },
    created_at: '2026-01-05T10:00:00+00:00',
    updated_at: '2026-01-06T10:00:00+00:00',
  };
}
