import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepickerToggleHarness } from '@angular/material/datepicker/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { formatDateOnly } from '@shared/utils/picker-value';
import { SEARCH_QUERY_LOG_PERMISSIONS } from '../../search-query-log.permissions';
import { SearchQueryLogListComponent } from './search-query-log-list.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

/**
 * `Tenant\SearchController::queryLog` keeps `dateRange` only when it arrives as
 * an array, and `SearchQueryLogFilter::dateRange()` then requires exactly two
 * elements — so a comma-joined scalar would be dropped twice over.
 */
describe('SearchQueryLogListComponent — searched-between filter', () => {
  let fixture: ComponentFixture<SearchQueryLogListComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SearchQueryLogListComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInWith([SEARCH_QUERY_LOG_PERMISSIONS.show]);

    fixture = TestBed.createComponent(SearchQueryLogListComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url === apiUrl('search/query-log')).flush(emptyPage());
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders a date-range control in the filters popover', () => {
    const pill = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.filter-bar__pill--filters',
    );
    expect(pill).not.toBeNull();
    pill?.click();
    fixture.detectChanges();

    const range = document.querySelector('.date-range-filter[role="group"]');
    expect(range?.getAttribute('aria-labelledby')).toMatch(/-dateRange$/);
    expect(
      Array.from(range?.querySelectorAll('input[readonly]') ?? []).map((input) =>
        input.getAttribute('placeholder'),
      ),
    ).toEqual(['pickers.from', 'pickers.to']);
  });

  it('applies the range after both calendar days have been picked', async () => {
    const pill = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.filter-bar__pill--filters',
    );
    pill?.click();
    fixture.detectChanges();

    const loader = TestbedHarnessEnvironment.documentRootLoader(fixture);
    const toggle = await loader.getHarness(MatDatepickerToggleHarness);
    await toggle.openCalendar();
    const calendar = await toggle.getCalendar();
    await calendar.selectCell({ text: '1' });
    http.expectNone((r) => r.url === apiUrl('search/query-log'));
    await calendar.selectCell({ text: '2' });
    await fixture.whenStable();

    const today = new Date();
    const from = formatDateOnly(new Date(today.getFullYear(), today.getMonth(), 1));
    const to = formatDateOnly(new Date(today.getFullYear(), today.getMonth(), 2));
    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.get('dateRange[0]')).toBe(`${from} 00:00:00`);
    expect(request.request.params.get('dateRange[1]')).toBe(`${to} 23:59:59.999999`);
    request.flush(emptyPage());
  });

  it('restores a range from the URL and clears it through the active filter chip', async () => {
    await TestBed.inject(Router).navigate([], {
      queryParams: { dateRange: ['2026-08-01', '2026-08-31'] },
    });
    fixture.detectChanges();

    const request = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(request.request.params.get('dateRange[0]')).toBe('2026-08-01');
    expect(request.request.params.get('dateRange[1]')).toBe('2026-08-31');
    expect(request.request.params.has('dateRange')).toBe(false);
    // Never on this surface, and a mismatched one is a 404 here.
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush(emptyPage());
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.filter-bar__pill--filters')?.click();
    fixture.detectChanges();
    const dates = document.querySelectorAll<HTMLInputElement>('app-date-range-filter input');
    expect(Array.from(dates, (date) => date.value)).toEqual(['8/1/2026', '8/31/2026']);

    host.querySelector<HTMLButtonElement>('.filter-bar__chip')?.click();
    await fixture.whenStable();
    const cleared = http.expectOne((r) => r.url === apiUrl('search/query-log'));
    expect(cleared.request.params.has('dateRange[0]')).toBe(false);
    expect(cleared.request.params.has('dateRange[1]')).toBe(false);
    cleared.flush(emptyPage());
  });
});

function emptyPage() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [],
      pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
    },
  };
}
