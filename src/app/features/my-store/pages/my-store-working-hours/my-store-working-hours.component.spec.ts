import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { WeekDay } from '@domain/enums/week-day';
import { MyStoreWorkingHoursComponent } from './my-store-working-hours.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('MyStoreWorkingHoursComponent', () => {
  let fixture: ComponentFixture<MyStoreWorkingHoursComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [MyStoreWorkingHoursComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render(): void {
    fixture = TestBed.createComponent(MyStoreWorkingHoursComponent);
    fixture.detectChanges();
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  /**
   * `GET /me` loads `workingDays` and `dayOff` — the open days and the closed
   * days — and never `workingHours`. A component ported from the platform-admin
   * dashboard reads the latter and would show an empty week on every store.
   */
  it('rebuilds the week from the open and closed day lists, in week order', () => {
    setUp();
    signInAsOwner();
    render();

    http
      .expectOne((r) => r.url === apiUrl('/me'))
      .flush(
        envelope({
          ...tenant(),
          working_days: [
            {
              id: 3,
              day: WeekDay.Monday,
              day_name: 'Monday',
              is_open: 1,
              slots: [{ id: 1, from: '09:00', to: '17:00' }],
            },
          ],
          day_off: [{ id: 1, day: WeekDay.Saturday, day_name: 'Saturday', is_open: 0, slots: [] }],
        }),
      );
    fixture.detectChanges();

    const week = fixture.componentInstance.week();
    expect(week).toHaveLength(2);
    // WeekDay numbers Sunday=1 … Saturday=7, so Monday precedes Saturday.
    expect(week.map((day) => day.day)).toEqual([WeekDay.Monday, WeekDay.Saturday]);
    expect(week[0]?.slots).toHaveLength(1);
    expect(week[1]?.is_open).toBe(0);
  });

  it('warns that saving replaces the whole week', () => {
    setUp();
    signInAsOwner();
    render();
    http.expectOne((r) => r.url === apiUrl('/me')).flush(envelope(tenant()));
    fixture.detectChanges();

    expect(find('working-hours-replace-notice')).not.toBeNull();
  });

  it('says so when no hours have been set yet', () => {
    setUp();
    signInAsOwner();
    render();
    http.expectOne((r) => r.url === apiUrl('/me')).flush(envelope(tenant()));
    fixture.detectChanges();

    expect(find('working-hours-never-configured')).not.toBeNull();
  });

  it('renders an error with a retry, and recovers', () => {
    setUp();
    signInAsOwner();
    render();
    http
      .expectOne((r) => r.url === apiUrl('/me'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('error');

    fixture.componentInstance.reload();
    http.expectOne((r) => r.url === apiUrl('/me')).flush(envelope(tenant()));
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
  });

  it('reports no unsaved changes before the operator touches the editor', () => {
    setUp();
    signInAsOwner();
    render();
    http.expectOne((r) => r.url === apiUrl('/me')).flush(envelope(tenant()));
    fixture.detectChanges();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function tenant() {
  return {
    id: 1,
    code: 'ACME',
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: 'Acme',
    slug: 'acme',
    email: null,
    phone: '+201234567890',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
  };
}
