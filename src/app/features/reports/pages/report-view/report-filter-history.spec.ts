import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Subject, filter, firstValueFrom } from 'rxjs';

import { ReportPayload } from '@domain/models/report.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

describe('ReportViewComponent browser history', () => {
  it('restores filters and cancels obsolete reads when going Back and Forward', async () => {
    const reads = [
      new Subject<ReportPayload>(),
      new Subject<ReportPayload>(),
      new Subject<ReportPayload>(),
      new Subject<ReportPayload>(),
    ] as const;
    const pending = [...reads];
    const read = vi.fn(() => pending.shift() ?? NEVER);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'reports/:type', component: ReportViewComponent }]),
        provideLocationMocks(),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: ReportsApiService,
          useValue: {
            read,
            startExport: () => NEVER,
            exportStatus: () => NEVER,
            download: () => NEVER,
          },
        },
      ],
    });
    signInWith([REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export]);

    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    const location = TestBed.inject(Location);
    const harness = await RouterTestingHarness.create();
    const initialQuery = { period: 'weekly', from: '2026-11-01', to: '2026-11-07' };
    const component = await harness.navigateByUrl(
      '/reports/revenue?period=weekly&from=2026-11-01&to=2026-11-07',
      ReportViewComponent,
    );
    expect(read).toHaveBeenLastCalledWith('revenue', initialQuery);

    const navigate = async (change: () => void) => {
      const finished = firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
      change();
      await finished;
      harness.detectChanges();
    };
    await navigate(() => component.setTo('2026-11-15'));
    expect(read).toHaveBeenCalledTimes(2);
    expect(reads[0].observed).toBe(false);
    expect(read).toHaveBeenLastCalledWith('revenue', { ...initialQuery, to: '2026-11-15' });

    await navigate(() => location.back());
    expect(component.to()).toBe('2026-11-07');
    expect(reads[1].observed).toBe(false);
    expect(read).toHaveBeenLastCalledWith('revenue', initialQuery);

    await navigate(() => location.forward());
    expect(component.to()).toBe('2026-11-15');
    expect(reads[2].observed).toBe(false);
    expect(read).toHaveBeenCalledTimes(4);

    const latest: ReportPayload = { report_type: 'revenue', available: true, data: { paid_total: '22.00' } };
    reads[3].next(latest);
    reads[2].next({ ...latest, data: { paid_total: '11.00' } });
    reads[1].error({ statusCode: 500, message: 'Obsolete response' });
    expect(component.record()).toEqual(latest);
    expect(component.status()).toBe('ready');
  });
});
