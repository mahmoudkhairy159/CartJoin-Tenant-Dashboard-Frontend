import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, DestroyRef, Injectable, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { LoadingService } from '@core/loading/loading.service';
import { SKIP_GLOBAL_LOADING, loadingInterceptor } from '@core/interceptors/loading.interceptor';
import { ExportJobStatusResponse } from '@domain/models/export-job.model';
import { ApiClient } from './api-client.service';
import { CrudApiService } from './crud-api.service';
import { ExportJobService } from './export-job.service';
import {
  JobRegistryEntry,
  JobRegistryService,
  ReportJobEntry,
  StandardJobEntry,
} from './job-registry.service';

/** A minimal concrete `CrudApiService` so the inherited poll methods can be driven. */
@Injectable({ providedIn: 'root' })
class ProbeApiService extends CrudApiService<{ id: number }> {
  constructor() {
    super(inject(ApiClient), 'probes');
  }
}

describe('JobRegistryService', () => {
  let registry: JobRegistryService;

  /** `noUncheckedIndexedAccess` is on; a spec asserting on row 0 should fail loudly if there is none. */
  function first(): JobRegistryEntry {
    const entry = registry.entries()[0];
    if (!entry) {
      throw new Error('expected at least one registry entry');
    }
    return entry;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    registry = TestBed.inject(JobRegistryService);
  });

  describe('session-scoped accumulation', () => {
    it('starts empty — there is no backend jobs-list to seed it from', () => {
      expect(registry.entries()).toEqual([]);
      expect(registry.activeCount()).toBe(0);
    });

    it('accumulates jobs across resources within the session', () => {
      registry.recordStandard({
        jobId: 'job-1',
        resourceKey: 'admins',
        kind: 'export',
        phase: 'polling',
        status: 'QUEUED',
      });
      registry.recordStandard({
        jobId: 'job-2',
        resourceKey: 'vendors',
        kind: 'export',
        phase: 'polling',
        status: 'PROCESSING',
      });
      registry.recordReportExport({
        jobId: 'job-3',
        resourceKey: 'reports.revenue',
        phase: 'polling',
        status: 'queued',
      });

      expect(registry.entries()).toHaveLength(3);
      expect(registry.activeCount()).toBe(3);
    });

    it('updates a job in place instead of appending a row per poll', () => {
      registry.recordStandard({
        jobId: 'job-1',
        resourceKey: 'admins',
        kind: 'export',
        phase: 'polling',
        status: 'QUEUED',
      });
      registry.recordStandard({
        jobId: 'job-1',
        resourceKey: 'admins',
        kind: 'export',
        phase: 'ready',
        status: 'COMPLETED',
      });

      expect(registry.entries()).toHaveLength(1);
      expect(first().phase).toBe('ready');
      expect(first().completedAt).not.toBeNull();
      expect(registry.activeCount()).toBe(0);
    });

    it('keeps an export and an import with the same job id apart', () => {
      registry.recordStandard({
        jobId: 'same',
        resourceKey: 'admins',
        kind: 'export',
        phase: 'polling',
      });
      registry.recordStandard({
        jobId: 'same',
        resourceKey: 'admins',
        kind: 'import',
        phase: 'polling',
      });

      expect(registry.entries()).toHaveLength(2);
    });

    it('clearFinished drops terminal rows and keeps running ones', () => {
      registry.recordStandard({
        jobId: 'done',
        resourceKey: 'admins',
        kind: 'export',
        phase: 'ready',
      });
      registry.recordStandard({
        jobId: 'busy',
        resourceKey: 'users',
        kind: 'export',
        phase: 'polling',
      });

      registry.clearFinished();

      expect(registry.entries().map((entry) => entry.jobId)).toEqual(['busy']);
    });
  });

  describe('discriminated union', () => {
    it('keeps report statuses lowercase and never coerces them to the §6.5-A names', () => {
      registry.recordReportExport({
        jobId: 'report-job',
        resourceKey: 'reports.profit',
        phase: 'ready',
        status: 'ready',
        downloadUrl: '/storage/reports/report-job.json',
        expiresAt: '2026-09-06T10:00:00+00:00',
      });

      const entry = first() as ReportJobEntry;
      expect(entry.kind).toBe('report-export');
      expect(entry.status).toBe('ready');
      expect(entry.downloadUrl).toBe('/storage/reports/report-job.json');
      expect(entry.expiresAt).toBe('2026-09-06T10:00:00+00:00');
    });

    it('keeps standard statuses uppercase and carries no download url', () => {
      registry.recordStandard({
        jobId: 'std',
        resourceKey: 'tenants',
        kind: 'export',
        phase: 'ready',
        status: 'COMPLETED',
      });

      const entry = first() as StandardJobEntry;
      expect(entry.kind).toBe('export');
      expect(entry.status).toBe('COMPLETED');
      expect('downloadUrl' in entry).toBe(false);
    });

    it('never offers a download for an expired job', () => {
      registry.recordReportExport({
        jobId: 'gone',
        resourceKey: 'reports.orders',
        phase: 'expired',
      });

      expect(registry.actionsFor(first())).toEqual(['re-run']);
    });

    it('offers recheck plus re-run on a timeout', () => {
      registry.recordStandard({
        jobId: 'slow',
        resourceKey: 'users',
        kind: 'export',
        phase: 'timeout',
      });

      expect(registry.actionsFor(first())).toEqual(['recheck', 're-run']);
    });
  });

  describe('wiring into ExportJobService', () => {
    it('records nothing when the caller did not opt in', () => {
      const service = TestBed.inject(ExportJobService);
      service
        .startAndPoll(
          () => of({ job_id: 'j1', status: 'QUEUED' as const, estimated_count: 1 }),
          () => of(statusResponse('COMPLETED')),
          { intervalMs: 0, maxPolls: 1 },
        )
        .subscribe();

      expect(registry.entries()).toEqual([]);
    });

    it('records the lifecycle when the caller opts in', async () => {
      const service = TestBed.inject(ExportJobService);
      const states: string[] = [];

      service
        .startAndPoll(
          () => of({ job_id: 'j1', status: 'QUEUED' as const, estimated_count: 1 }),
          () => of(statusResponse('COMPLETED')),
          {
            intervalMs: 0,
            maxPolls: 1,
            register: { resourceKey: 'admins', kind: 'export' },
          },
        )
        .subscribe((state) => states.push(state.phase));

      // `timer(0, …)` schedules the first poll on a macrotask, so the terminal
      // phase lands after the microtask queue drains.
      await new Promise((resolve) => setTimeout(resolve, 0));

      // The public phase sequence is unchanged by registration.
      expect(states).toEqual(['starting', 'polling', 'ready']);
      expect(registry.entries()).toHaveLength(1);
      expect(first().resourceKey).toBe('admins');
      expect(first().phase).toBe('ready');
    });

    it('stops recording once the host component is destroyed', () => {
      @Component({ standalone: true, template: '' })
      class HostComponent {
        readonly destroyRef = inject(DestroyRef);
        readonly service = inject(ExportJobService);

        run(status: Observable<ExportJobStatusResponse>) {
          return this.service.startAndPoll(
            () => of({ job_id: 'j9', status: 'QUEUED' as const, estimated_count: 1 }),
            () => status,
            {
              destroyRef: this.destroyRef,
              intervalMs: 10_000,
              maxPolls: 5,
              register: { resourceKey: 'users', kind: 'export' },
            },
          );
        }
      }

      const fixture = TestBed.createComponent(HostComponent);
      fixture.componentInstance.run(of(statusResponse('PROCESSING'))).subscribe();
      const recordedWhileAlive = registry.entries().length;

      fixture.destroy();
      // A destroyed component's poll is unsubscribed, so no further row can
      // appear: cancellation on destroy is the pre-existing guarantee and
      // registration must not resurrect the stream.
      expect(registry.entries()).toHaveLength(recordedWhileAlive);
      expect(first().jobId).toBe('j9');
    });
  });

  describe('global loading bar', () => {
    /**
     * The demonstrable gap this work closed: `SKIP_GLOBAL_LOADING` existed but
     * had no caller, so every 3-second poll pulsed the app-wide indicator.
     */
    it('is not driven by background status polling', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(withInterceptors([loadingInterceptor])),
          provideHttpClientTesting(),
        ],
      });

      const http = TestBed.inject(HttpTestingController);
      const loading = TestBed.inject(LoadingService);
      const api = TestBed.inject(ProbeApiService);

      api.list().subscribe();
      expect(loading.activeRequests()).toBe(1);
      http.expectOne((request) => request.url.endsWith('/probes')).flush({ data: {} });
      expect(loading.activeRequests()).toBe(0);

      api.exportStatus('job-1').subscribe();
      expect(loading.activeRequests()).toBe(0);
      const poll = http.expectOne((request) => request.url.endsWith('/probes/export/job-1/status'));
      expect(poll.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
      poll.flush({ data: statusResponse('PROCESSING') });

      api.importValidationStatus('job-2').subscribe();
      expect(loading.activeRequests()).toBe(0);
      const validation = http.expectOne((request) =>
        request.url.endsWith('/probes/import/validate/job-2/status'),
      );
      expect(validation.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);
      validation.flush({ data: statusResponse('PROCESSING') });

      http.verify();
    });
  });
});

function statusResponse(status: ExportJobStatusResponse['status']): ExportJobStatusResponse {
  return {
    job_id: 'j1',
    status,
    requested_at: '2026-09-05T10:00:00+00:00',
    completed_at: status === 'COMPLETED' ? '2026-09-05T10:01:00+00:00' : null,
  };
}
