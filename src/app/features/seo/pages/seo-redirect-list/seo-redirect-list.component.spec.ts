import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SeoRedirectListComponent } from './seo-redirect-list.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('SeoRedirectListComponent', () => {
  let fixture: ComponentFixture<SeoRedirectListComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SeoRedirectListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({}),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();

    fixture = TestBed.createComponent(SeoRedirectListComponent);
    fixture.detectChanges();
    http
      .match((r) => r.url === apiUrl('/seo/redirects'))
      .forEach((request) =>
        request.flush({
          success: true,
          statusCode: 200,
          data: {
            data: [],
            pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: 0, to: 0 },
          },
        }),
      );
    fixture.detectChanges();
  });

  afterEach(() => {
    http
      .match(() => true)
      .forEach((request) => {
        if (!request.cancelled) {
          request.flush({ success: true, statusCode: 200, data: null });
        }
      });
    http.verify();
  });

  /**
   * `from_path` is a real `StoreSeoRedirectRequest` key. Before this the
   * refusal reached only the page alert, and neither path input was marked.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.startCreate();
    // The inline form only exists once `editing()` is set, and the 422 must
    // reach a control the `formGroup` directive is already bound to.
    fixture.detectChanges();
    component.form.setValue({
      from_path: '/old',
      to_path: '/new',
      target_product_id: null,
      type: component.form.controls.type.value,
      is_active: true,
    });
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/seo/redirects') && r.method === 'POST')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { from_path: ['This path already redirects somewhere.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    console.log(
      'OUTSTANDING',
      http.match(() => true).map((r) => r.request.method + ' ' + r.request.url),
    );
    expect(component.form.controls.from_path.hasError('api')).toBe(true);
    expect(component.controlError('from_path')).toBe('This path already redirects somewhere.');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="redirect-from-error"]')
        ?.textContent?.trim(),
    ).toBe('This path already redirects somewhere.');
  });

  /**
   * The self-redirect bail happens after `begin()` flipped `busy`. Without
   * releasing it the save button stayed disabled and the form looked dead.
   */
  it('releases the busy flag when it refuses a self-redirect locally', () => {
    const component = fixture.componentInstance;
    component.startCreate();
    fixture.detectChanges();
    component.form.patchValue({ from_path: '/loop', to_path: '/loop' });
    component.submit();

    expect(component.busy()).toBe(false);
    expect(component.formError()).toBe('seo.redirects.errors.selfRedirect');
  });

  it('sends the product ID in place of a fixed path', () => {
    const component = fixture.componentInstance;
    component.startCreate();
    component.setDestination('product');
    component.form.patchValue({ from_path: '/old', to_path: '/ignored', target_product_id: 23 });
    component.submit();

    const create = http.expectOne((r) => r.url === apiUrl('/seo/redirects') && r.method === 'POST');
    expect(create.request.body).toMatchObject({ from_path: '/old', to_path: null, target_product_id: 23 });
    create.flush({ success: true, statusCode: 201, data: null });
  });
});
