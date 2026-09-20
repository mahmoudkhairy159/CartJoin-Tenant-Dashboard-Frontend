import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { UserGroupFormComponent } from './user-group-form.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('UserGroupFormComponent', () => {
  let fixture: ComponentFixture<UserGroupFormComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UserGroupFormComponent],
      providers: [
        provideRouter([{ path: 'user-groups', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({}),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();

    fixture = TestBed.createComponent(UserGroupFormComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /**
   * `name` is a real `StoreUserGroupRequest` key. Before this a 422 reached
   * only the page alert and the raw input carried no message of its own.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.form.setValue({ name: 'Wholesale', description: '', is_default: false });
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/user-groups') && r.method === 'POST')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { name: ['A group with that name already exists.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.form.controls.name.hasError('api')).toBe(true);
    expect(component.controlError('name')).toBe('A group with that name already exists.');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="user-group-name-error"]')
        ?.textContent?.trim(),
    ).toBe('A group with that name already exists.');
  });
});
