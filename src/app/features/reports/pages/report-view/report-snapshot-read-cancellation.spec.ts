import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Subject, of } from 'rxjs';

import { ReportPayload } from '@domain/models/report.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

// Regression: the snapshot read is owned by the screen — a late response from
// a superseded reload must never overwrite the newer filters' record or set
// the error state from a stale callback.
describe('ReportViewComponent snapshot-read cancellation', () => {
  const stalePayload: ReportPayload = {
    report_type: 'revenue',
    available: true,
    data: { paid_total: '11.00' },
  };
  const freshPayload: ReportPayload = {
    report_type: 'revenue',
    available: true,
    data: { paid_total: '22.00' },
  };

  function setUp() {
    const staleRead = new Subject<ReportPayload>();
    const freshRead = new Subject<ReportPayload>();
    const queue: Subject<ReportPayload>[] = [staleRead, freshRead];
    TestBed.configureTestingModule({
      imports: [ReportViewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ type: 'revenue' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: {
              paramMap: convertToParamMap({ type: 'revenue' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        {
          provide: ReportsApiService,
          useValue: {
            read: () => queue.shift() ?? NEVER,
            startExport: () => NEVER,
            exportStatus: () => NEVER,
            download: () => NEVER,
          },
        },
      ],
    });
    signInWith([REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export]);
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.detectChanges();
    return { fixture, staleRead, freshRead };
  }

  it('discards a late snapshot response after the date range changes', () => {
    const { fixture, staleRead, freshRead } = setUp();
    expect(staleRead.observed).toBe(true);

    fixture.componentInstance.setFrom('2026-01-15');
    expect(staleRead.observed).toBe(false);

    staleRead.next(stalePayload);
    expect(fixture.componentInstance.record()).toBeNull();

    freshRead.next(freshPayload);
    expect(fixture.componentInstance.record()).toEqual(freshPayload);

    staleRead.error({ message: 'boom', statusCode: 500 });
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.errorMessage()).toBe('errors.generic');
    fixture.destroy();
  });

  it('cancels the in-flight snapshot read on destruction', () => {
    const { fixture, staleRead } = setUp();
    fixture.destroy();
    expect(staleRead.observed).toBe(false);
  });
});
