import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { STUB_LIVE_PREVIEW } from '../../components/cms-live-preview/cms-live-preview.stub';
import { NavigationMenuFormComponent } from './navigation-menu-form.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('NavigationMenuFormComponent preview URL guard', () => {
  let fixture: ComponentFixture<NavigationMenuFormComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NavigationMenuFormComponent],
      providers: [
        provideRouter([{ path: 'cms/navigation-menus', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub(),
      ],
    }).overrideComponent(NavigationMenuFormComponent, STUB_LIVE_PREVIEW);
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(NavigationMenuFormComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.match(() => true).forEach((request) => {
      if (!request.cancelled) request.flush({ success: true, statusCode: 200, data: null });
    });
  });

  function externalItem(url: string) {
    const component = fixture.componentInstance;
    component.addItem();
    const item = component.items.at(component.items.length - 1);
    item.patchValue({ label: 'Sale', link_kind: 'external', url });
    return item;
  }

  const previewItem = () => fixture.componentInstance.liveDraft().en.menu!.items[0]!;

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '//evil.example',
    '/\\evil.example',
    '/sale now',
    'https://user:pw@example.com',
  ])('sends a null href to the preview for %j and marks the item invalid', (url) => {
    const item = externalItem(url);

    expect(previewItem().href).toBeNull();
    expect(previewItem().url).toBeNull();
    expect(item.hasError('missingDestination')).toBe(true);
  });

  it.each(['/page/sale', 'https://example.com/sale', 'http://example.com/sale'])(
    'forwards valid URL %j to the preview',
    (url) => {
      const item = externalItem(`  ${url}  `);

      expect(previewItem().href).toBe(url);
      expect(previewItem().url).toBe(url);
      expect(item.hasError('missingDestination')).toBe(false);
    },
  );
});
