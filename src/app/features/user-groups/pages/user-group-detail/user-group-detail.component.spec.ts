import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { UserGroupDetailComponent } from './user-group-detail.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('UserGroupDetailComponent', () => {
  let fixture: ComponentFixture<UserGroupDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [UserGroupDetailComponent],
      providers: [
        provideRouter([{ path: 'user-groups', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ id: '4' }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function flushGroup(): void {
    http
      .expectOne((r) => r.url === apiUrl('/user-groups/4') && r.method === 'GET')
      .flush(envelope(group()));
    fixture.detectChanges();
  }

  function flushMembers(): void {
    http
      .expectOne((r) => r.url === apiUrl('/user-groups/4/members') && r.method === 'GET')
      .flush(
        envelope({
          items: [{ id: 7, name: 'Dana', email: 'dana@example.com' }],
          pagination: { total: 1, per_page: 25, current_page: 1, last_page: 1 },
        }),
      );
    fixture.detectChanges();
  }

  /**
   * A first read owns the page; a re-read — after a member is added or removed —
   * only dims the record that is already on it.
   */
  it('collapses into the loading block only on a first read', () => {
    setUp();
    fixture = TestBed.createComponent(UserGroupDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');

    flushGroup();
    flushMembers();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Wholesale');

    flushGroup();

    expect(fixture.componentInstance.refreshing()).toBe(false);

    flushMembers();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function group() {
  return {
    id: 4,
    tenant_id: 1,
    name: 'Wholesale',
    description: 'Bulk buyers',
    is_default: false,
    member_count: 1,
    created_at: null,
    updated_at: null,
  };
}
