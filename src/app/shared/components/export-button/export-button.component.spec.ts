import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';

import { ExportJobDispatch, ExportJobStatusResponse } from '@domain/models/export-job.model';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ExportButtonApi, ExportButtonComponent } from './export-button.component';

describe('ExportButtonComponent', () => {
  let fixture: ComponentFixture<ExportButtonComponent>;
  let component: ExportButtonComponent;
  let api: ExportButtonApi;
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let anchorClick: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      start: vi.fn(() => of(dispatch())),
      status: vi.fn(() => of(statusResponse('PROCESSING'))),
      download: vi.fn(() => of(new Blob(['workbook']))),
    };

    createObjectURL = vi.fn(() => 'blob:export');
    revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [ExportButtonComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(ExportButtonComponent);
    fixture.componentRef.setInput('api', api);
    fixture.componentRef.setInput('filenamePrefix', 'admins_export');
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.useRealTimers();
    anchorClick.mockRestore();
  });

  it('starts the export with the host filters when clicked', () => {
    fixture.detectChanges();

    (querySelector('[data-testid="export-start"]') as HTMLButtonElement).click();

    expect(api.start).toHaveBeenCalledTimes(1);
    // The dispatch is synchronous in this fixture, so the job is already registered.
    expect(component.state()?.jobId).toBe('job-1');
  });

  it('renders the starting phase while the dispatch request is in flight', () => {
    api.start = vi.fn(() => new Subject<ExportJobDispatch>());
    component.start();
    fixture.detectChanges();

    expect(component.state()?.phase).toBe('starting');
    expect(api.status).not.toHaveBeenCalled();
  });

  it('moves from starting through polling to ready and offers the download', () => {
    api.status = vi
      .fn(() => of(statusResponse('COMPLETED')))
      .mockReturnValueOnce(of(statusResponse('QUEUED')))
      .mockReturnValueOnce(of(statusResponse('PROCESSING')));
    component.start();

    // The first poll is scheduled at 0ms; the clock must reach 0 before it fires.
    vi.advanceTimersByTime(0);
    expect(api.status).toHaveBeenCalledWith('job-1');
    expect(component.state()?.phase).toBe('polling');

    vi.advanceTimersByTime(3_000);
    expect(component.state()?.phase).toBe('polling');

    vi.advanceTimersByTime(3_000);
    expect(component.state()?.phase).toBe('ready');
    fixture.detectChanges();

    expect(querySelector('[data-testid="export-download"]')).not.toBeNull();
    expect(querySelector('[data-testid="export-status"]')).toBeNull();
  });

  it('downloads the blob as admins_export_{job_id}.xlsx and revokes the object URL', () => {
    api.status = vi.fn(() => of(statusResponse('COMPLETED')));
    component.start();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    (querySelector('[data-testid="export-download"]') as HTMLButtonElement).click();

    expect(api.download).toHaveBeenCalledWith('job-1');
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(anchorClick).toHaveBeenCalledTimes(1);
    const anchor = anchorClick.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('admins_export_job-1.xlsx');
    expect(anchor.href).toBe('blob:export');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export');
  });

  it('saves with the csv extension when the host says the export streams CSV', () => {
    fixture.componentRef.setInput('fileExtension', 'csv');
    api.status = vi.fn(() => of(statusResponse('COMPLETED')));
    component.start();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    (querySelector('[data-testid="export-download"]') as HTMLButtonElement).click();

    const anchor = anchorClick.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('admins_export_job-1.csv');
  });

  it('blocks re-running an export while its file is downloading', () => {
    const file = new Subject<Blob>();
    fixture.componentRef.setInput('allowRestart', true);
    api.status = vi.fn(() => of(statusResponse('COMPLETED')));
    api.download = vi.fn(() => file.asObservable());
    component.start();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    (querySelector('[data-testid="export-download"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const rerun = querySelector('[data-testid="export-rerun"]') as HTMLButtonElement;
    expect(rerun.disabled).toBe(true);
    component.start();
    expect(api.start).toHaveBeenCalledTimes(1);

    file.next(new Blob(['data']));
    file.complete();
    fixture.detectChanges();
    expect(rerun.disabled).toBe(false);
    rerun.click();
    expect(api.start).toHaveBeenCalledTimes(2);
  });

  it('renders the empty-export 400 message and starts no polling', () => {
    api.start = vi.fn(() =>
      throwError(() => ({
        statusCode: 400,
        message: 'No admins found matching the specified criteria.',
      })),
    );
    component.start();

    expect(component.state()?.phase).toBe('failed');
    expect(api.status).not.toHaveBeenCalled();
    fixture.detectChanges();

    const text = querySelector('[data-testid="export-status"]')?.textContent ?? '';
    expect(text).toContain('No admins found matching the specified criteria.');
    expect(querySelector('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('shows a cooldown with retry instead of a generic error on a 429', () => {
    api.start = vi.fn(() => throwError(() => ({ statusCode: 429, message: 'Too Many Attempts.' })));
    component.start();
    fixture.detectChanges();

    expect(component.state()?.phase).toBe('failed');
    const text = querySelector('[data-testid="export-status"]')?.textContent ?? '';
    expect(text).toContain('export.cooldown.message');
    expect(text).not.toContain('Too Many Attempts.');
    expect(querySelector('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('renders the server message with a re-run on EXPIRED and never a download', () => {
    api.status = vi.fn(() =>
      throwError(() => ({ statusCode: 400, message: 'Export job cannot be downloaded anymore.' })),
    );
    component.start();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    expect(component.state()?.phase).toBe('expired');
    const text = querySelector('[data-testid="export-status"]')?.textContent ?? '';
    expect(text).toContain('Export job cannot be downloaded anymore.');
    expect(querySelector('[data-testid="export-download"]')).toBeNull();

    // The SAME start mock serves both the initial run and the re-run, so the
    // re-run is the second call on it.
    (querySelector('[data-testid="export-retry"]') as HTMLButtonElement).click();
    expect(api.start).toHaveBeenCalledTimes(2);
  });

  it('recovers from a timeout with a manual re-check that resumes polling', () => {
    api.status = vi.fn(() => of(statusResponse('QUEUED')));
    component.start();
    vi.advanceTimersByTime(39 * 3_000);

    expect(component.state()?.phase).toBe('timeout');
    vi.advanceTimersByTime(3_000);
    expect(api.status).toHaveBeenCalledTimes(40);

    api.status = vi.fn(() => of(statusResponse('COMPLETED')));
    component.recheck();
    vi.advanceTimersByTime(0);
    expect(component.state()?.phase).toBe('ready');
  });

  it('treats a failed download as expired with a re-run, not a retried dead link', () => {
    api.status = vi.fn(() => of(statusResponse('COMPLETED')));
    component.start();
    vi.advanceTimersByTime(0);

    api.download = vi.fn(() =>
      throwError(() => ({ statusCode: 404, message: 'This job is missing or unavailable.' })),
    );
    component.download();

    expect(component.state()?.phase).toBe('expired');
    expect(component.state()?.message).toBe('This job is missing or unavailable.');
  });

  it('stops polling when destroyed mid-poll', () => {
    api.status = vi.fn(() => of(statusResponse('PROCESSING')));
    component.start();
    vi.advanceTimersByTime(0);
    expect(api.status).toHaveBeenCalledTimes(1);

    fixture.destroy();
    vi.advanceTimersByTime(30_000);

    expect(api.status).toHaveBeenCalledTimes(1);
  });

  function querySelector(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

function dispatch(jobId = 'job-1'): ExportJobDispatch {
  return { job_id: jobId, status: 'QUEUED', estimated_count: 12 };
}

function statusResponse(status: ExportJobStatusResponse['status']): ExportJobStatusResponse {
  return {
    job_id: 'job-1',
    status,
    requested_at: '2026-08-17T10:00:00+00:00',
    completed_at: null,
  };
}
