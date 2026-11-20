import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpActivityTracker, httpActivityInterceptor } from './http-activity.interceptor';
import { apiUrl } from '../../../testing/api-url';

describe('httpActivityInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let tracker: HttpActivityTracker;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpActivityInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    tracker = TestBed.inject(HttpActivityTracker);
  });

  afterEach(() => controller.verify());

  it('tracks API requests started after a mark until they finish', () => {
    const settled = vi.fn();
    tracker.settled.subscribe(settled);
    const before = apiUrl('before');
    const after = apiUrl('after');

    http.get(before).subscribe();
    const mark = tracker.mark();
    expect(tracker.hasActiveSince(mark)).toBe(false);

    http.get(after).subscribe({ error: () => undefined });
    expect(tracker.hasActiveSince(mark)).toBe(true);

    controller.expectOne(before).flush({});
    expect(tracker.hasActiveSince(mark)).toBe(true);

    controller.expectOne(after).flush({}, { status: 500, statusText: 'Server Error' });
    expect(tracker.hasActiveSince(mark)).toBe(false);
    expect(settled).toHaveBeenCalledTimes(2);
  });

  it('ignores static asset requests such as translation catalogues', () => {
    const mark = tracker.mark();

    http.get('/i18n/ar.json').subscribe();
    expect(tracker.hasActiveSince(mark)).toBe(false);

    controller.expectOne('/i18n/ar.json').flush({});
  });
});
