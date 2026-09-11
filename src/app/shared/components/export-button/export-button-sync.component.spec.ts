import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ExportButtonComponent, SyncExportButtonApi } from './export-button.component';

/**
 * The synchronous export path (C4).
 *
 * The half that actually needs pinning is the failure path: because the request
 * asks for a blob, the platform's `{success:false, message}` envelope for an
 * empty filtered set arrives as an **undecoded `Blob`** with HTTP 400, and the
 * error mapper cannot read it (`Blob.text()` is async). Rendering that as a
 * generic error would tell an operator something broke when nothing did.
 */
describe('ExportButtonComponent (sync mode)', () => {
  let fixture: ComponentFixture<ExportButtonComponent>;
  let component: ExportButtonComponent;
  let api: SyncExportButtonApi;
  let anchorClick: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    api = { download: vi.fn(() => of(new Blob(['workbook']))) };

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:export'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [ExportButtonComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(ExportButtonComponent);
    fixture.componentRef.setInput('api', api);
    fixture.componentRef.setInput('mode', 'sync');
    fixture.componentRef.setInput('filenamePrefix', 'countries_export');
    component = fixture.componentInstance;
  });

  afterEach(() => anchorClick.mockRestore());

  it('downloads the file in one request, with no job to poll', () => {
    fixture.detectChanges();

    (querySelector('[data-testid="export-start"]') as HTMLButtonElement).click();

    expect(api.download).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(component.syncPhase()).toBe('idle');
    // No job id is ever involved, so nothing is left on screen afterwards.
    expect(component.state()).toBeNull();
  });

  it('shows a spinner while the download is in flight and refuses a second click', () => {
    api.download = vi.fn(() => new Subject<Blob>());
    component.start();
    fixture.detectChanges();

    expect(component.syncPhase()).toBe('downloading');
    expect(querySelector('[data-testid="export-status"]')).not.toBeNull();

    component.start();
    expect(api.download).toHaveBeenCalledTimes(1);
  });

  it('renders an empty filtered set as information, using the platform message', async () => {
    api.download = vi.fn(() =>
      throwError(() => blobError(400, 'No countries found for the selected filters.')),
    );

    component.start();
    await flushBlobRead();

    expect(component.syncPhase()).toBe('empty');
    expect(component.syncMessage()).toBe('No countries found for the selected filters.');
    // Informational, not an error: nothing went wrong, the filters matched
    // nothing. It must not be announced as an alert.
    const note = querySelector('[data-testid="export-status"]');
    expect(note?.getAttribute('role')).toBeNull();
    // And the operator can simply try again with different filters.
    expect(querySelector('[data-testid="export-start"]')).not.toBeNull();
  });

  it('treats any other failure as a real error with a retry', async () => {
    api.download = vi.fn(() => throwError(() => blobError(500, 'Something went wrong.')));

    component.start();
    await flushBlobRead();

    expect(component.syncPhase()).toBe('failed');
    expect(querySelector('[data-testid="export-status"]')?.getAttribute('role')).toBe('alert');
    expect(querySelector('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('falls back to the generic message when the blob is not a JSON envelope', async () => {
    const error: ApiError = {
      statusCode: 500,
      message: 'errors.generic',
      blob: new Blob(['<html>gateway timeout</html>']),
    };
    api.download = vi.fn(() => throwError(() => error));

    component.start();
    await flushBlobRead();

    expect(component.syncPhase()).toBe('failed');
    expect(component.syncMessage()).toBe('errors.generic');
  });

  describe('429 cooldown', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function throttledError(retryAfter: number): ApiError {
      const error = blobError(429, 'Too many export attempts.');
      error.retryAfter = retryAfter;
      return error;
    }

    async function startThrottled(retryAfter = 3): Promise<void> {
      api.download = vi.fn(() => throwError(() => throttledError(retryAfter)));
      component.start();
      await vi.advanceTimersByTimeAsync(0);
      // Let the blob text() microtasks settle under fake timers.
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      fixture.detectChanges();
    }

    it('enters a cooldown with the Retry-After seconds instead of a generic failure', async () => {
      await startThrottled(3);

      expect(component.syncPhase()).toBe('cooldown');
      expect(component.cooldownRemaining()).toBe(3);
      // Informational status (not an alert) — nothing is broken.
      expect(querySelector('[data-testid="export-status"]')?.getAttribute('role')).toBe('status');
      expect(querySelector('[data-testid="export-cooldown-remaining"]')).not.toBeNull();
    });

    it('blocks repeat export attempts while the cooldown is running', async () => {
      await startThrottled(3);

      component.start();
      expect(api.download).toHaveBeenCalledTimes(1);
    });

    it('counts down and re-enables the export when the cooldown expires', async () => {
      await startThrottled(2);

      vi.advanceTimersByTime(1000);
      expect(component.cooldownRemaining()).toBe(1);
      expect(component.syncPhase()).toBe('cooldown');

      vi.advanceTimersByTime(1000);
      expect(component.cooldownRemaining()).toBe(0);
      expect(component.syncPhase()).toBe('idle');
      fixture.detectChanges();
      expect(querySelector('[data-testid="export-start"]')).not.toBeNull();
    });

    it('clears the countdown timer on destroy', async () => {
      await startThrottled(5);

      fixture.destroy();

      // No further ticks may touch the destroyed component's signals.
      vi.advanceTimersByTime(10_000);
      expect(component.cooldownRemaining()).toBe(5);
    });
  });

  /** `Blob.text()` is a microtask; let it settle before asserting. */
  async function flushBlobRead(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
  }

  function querySelector(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

/**
 * What the interceptor produces for a failed `responseType: 'blob'` request:
 * the JSON body is still a `Blob`, so `message` is the generic fallback until
 * the caller parses it.
 */
function blobError(statusCode: number, message: string): ApiError {
  return {
    statusCode,
    message: 'errors.generic',
    blob: new Blob([JSON.stringify({ success: false, statusCode, message })]),
  };
}
