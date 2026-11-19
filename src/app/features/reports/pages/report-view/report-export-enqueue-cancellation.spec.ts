import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportViewComponent } from './report-view.component';

// Root-owned regression: the initial POST is part of the export lifecycle,
// even before the server returns a job id that can be polled.
describe('ReportViewComponent pending export enqueue cancellation', () => {
  afterEach(() => vi.useRealTimers());

  function setUp() {
    TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub({ type: 'revenue' }),
      ],
    });
    signInWith([REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export]);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    const respond = () => ({
      success: true,
      statusCode: 200,
      data: { report_type: 'revenue', available: false, reason: 'not_yet_available' },
    });
    http.expectOne((r) => r.method === 'GET' && r.url.includes('reports/revenue')).flush(respond());
    return { fixture, http, respond };
  }

  it('does not revive an old-period job when its enqueue response arrives late', () => {
    const { fixture, http, respond } = setUp();
    fixture.componentInstance.startExport();
    const enqueue = http.expectOne(
      (r) => r.method === 'POST' && r.url.includes('reports/revenue/export'),
    );
    fixture.componentInstance.setPeriod('monthly');
    http.expectOne((r) => r.method === 'GET' && r.url.includes('reports/revenue')).flush(respond());

    if (!enqueue.cancelled) {
      enqueue.flush({
        success: true,
        statusCode: 200,
        data: { job_id: '12345678-1234-4234-9234-123456789abc' },
      });
    }

    expect(enqueue.cancelled).toBe(true);
    expect(fixture.componentInstance.exportJobId()).toBeNull();
    expect(fixture.componentInstance.exportStatus()).toBeNull();
    expect(fixture.componentInstance.exporting()).toBe(false);
    fixture.destroy();
    http.verify();
  });

  it('cancels an in-flight status request when the period changes', async () => {
    const { fixture, http, respond } = setUp();
    fixture.componentInstance.startExport();
    http
      .expectOne((r) => r.method === 'POST')
      .flush({
        success: true,
        statusCode: 200,
        data: { job_id: '12345678-1234-4234-9234-123456789abc' },
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const status = http.expectOne((r) => r.url.includes('reports/exports/'));
    fixture.componentInstance.setPeriod('monthly');
    http.expectOne((r) => r.url.includes('reports/revenue')).flush(respond());
    if (!status.cancelled) {
      status.flush({ success: true, statusCode: 200, data: { status: 'ready' } });
    }

    expect(status.cancelled).toBe(true);
    expect(fixture.componentInstance.exportStatus()).toBeNull();
    expect(fixture.componentInstance.exportJobId()).toBeNull();
    fixture.destroy();
    http.verify();
  });

  it('releases a stalled status request and stops showing export progress', () => {
    vi.useFakeTimers();
    const { fixture, http } = setUp();
    fixture.componentInstance.startExport();
    http
      .expectOne((r) => r.method === 'POST')
      .flush({
        success: true,
        statusCode: 200,
        data: { job_id: '12345678-1234-4234-9234-123456789abc' },
      });
    vi.advanceTimersByTime(0);
    const status = http.expectOne((r) => r.url.includes('reports/exports/'));
    vi.advanceTimersByTime(15_001);

    expect(status.cancelled).toBe(true);
    expect(fixture.componentInstance.exporting()).toBe(false);
    fixture.destroy();
    http.verify();
  });
});
