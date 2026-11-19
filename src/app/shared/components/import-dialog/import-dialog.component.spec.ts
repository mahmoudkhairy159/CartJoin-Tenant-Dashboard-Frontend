import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatCheckboxChange } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ADMIN_IMPORT_MAX_BYTES } from '@shared/validators/admin-auth.validators';
import {
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';
import { PermissionKey } from '@core/authorization/permission-keys';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ToastService } from '@core/notifications/toast.service';
import { IMPORT_TEMPLATE_PERMISSIONS } from '@features/import-templates/import-templates.permissions';
import { apiUrl } from '../../../../testing/api-url';
import { signInWith } from '../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ImportDialogComponent, ImportDialogData } from './import-dialog.component';

describe('ImportDialogComponent', () => {
  let fixture: ComponentFixture<ImportDialogComponent>;
  let component: ImportDialogComponent;
  let api: ImportDialogData['api'];
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      startImport: vi.fn(() => of(undefined)),
      startImportValidation: vi.fn(() => of(undefined)),
      importValidationStatus: vi.fn(() => of(statusResponse('QUEUED'))),
    };
    dialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ImportDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { api } },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImportDialogComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects a wrong extension before any request is issued', () => {
    component.onFileChange(changeEvent(file('administrators.pdf', 1024)));

    expect(component.fileError()).toBe('export.import.errors.invalidExtension');
    expect(api.startImportValidation).not.toHaveBeenCalled();
    expect(api.startImport).not.toHaveBeenCalled();
  });

  it('rejects a file over the client-side limit before any request is issued', () => {
    component.onFileChange(changeEvent(file('administrators.xlsx', ADMIN_IMPORT_MAX_BYTES + 1)));

    expect(component.fileError()).toBe('export.import.errors.tooLarge');
    expect(api.startImportValidation).not.toHaveBeenCalled();
    expect(api.startImport).not.toHaveBeenCalled();
  });

  it('keeps the dry-run button disabled until a valid file is chosen', () => {
    expect(component.canSubmit()).toBe(false);

    component.onFileChange(changeEvent(file('administrators.pdf', 1024)));
    expect(component.canSubmit()).toBe(false);

    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    expect(component.canSubmit()).toBe(true);
  });

  it.each([
    ['9', 'export.import.errors.chunkSize'],
    ['1001', 'export.import.errors.chunkSize'],
    ['12.5', 'export.import.errors.chunkSize'],
    ['abc', 'export.import.errors.chunkSize'],
    ['', 'export.import.errors.chunkSize'],
  ])('rejects chunk_size %s outside the 10-1000 range', (raw, expected) => {
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.onChunkSizeInput(inputEvent(raw));

    expect(component.chunkSizeError()).toBe(expected);
    expect(component.canSubmit()).toBe(false);
  });

  it.each([['10'], ['500'], ['1000']])('accepts chunk_size %s', (raw) => {
    component.onChunkSizeInput(inputEvent(raw));

    expect(component.chunkSizeError()).toBeNull();
  });

  it('sends chunk_size and override as 1|0 with the file on the dry run', () => {
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.onChunkSizeInput(inputEvent('250'));
    component.onOverrideChange({ checked: false } as MatCheckboxChange);
    component.validateFile();

    expect(api.startImportValidation).toHaveBeenCalledTimes(1);
    expect(api.startImportValidation).toHaveBeenCalledWith({
      file: expect.any(File),
      chunk_size: 250,
      override: 0,
    });
  });

  it('polls the validation status and renders the preview defensively', () => {
    api.startImportValidation = vi.fn(() =>
      of({
        job_id: 'job-9',
        status: 'PROCESSING' as const,
        file_name: 'administrators.xlsx',
        file_size: '1024',
      }),
    );
    api.importValidationStatus = vi
      .fn(() => of(statusResponse('QUEUED')))
      .mockReturnValueOnce(of(statusResponse('PROCESSING')))
      .mockReturnValueOnce(
        of({
          ...statusResponse('COMPLETED'),
          preview: { total_rows: 12, valid_rows: 10, unknown_metric: { nested: true } },
        }),
      );
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.validateFile();

    // The first poll is scheduled at 0ms, so the clock must reach 0 before it fires.
    vi.advanceTimersByTime(0);
    expect(api.importValidationStatus).toHaveBeenCalledWith('job-9');
    expect(component.validationState()?.phase).toBe('polling');

    vi.advanceTimersByTime(3_000);
    expect(component.validationState()?.phase).toBe('ready');

    const rows = component.previewRows();
    expect(rows.map((row) => [row.key, row.value])).toEqual([
      ['total_rows', '12'],
      ['valid_rows', '10'],
      ['unknown_metric', '{"nested":true}'],
    ]);
  });

  it('maps a terminal polling error to the expired phase without a dead download', () => {
    api.startImportValidation = vi.fn(() =>
      of({
        job_id: 'job-9',
        status: 'QUEUED' as const,
        file_name: 'administrators.xlsx',
        file_size: '1024',
      }),
    );
    api.importValidationStatus = vi.fn(() =>
      throwError(() => ({ statusCode: 400, message: 'This validation job has expired.' })),
    );
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.validateFile();
    vi.advanceTimersByTime(0);

    expect(component.validationState()?.phase).toBe('expired');
    expect(component.validationState()?.message).toBe('This validation job has expired.');

    vi.advanceTimersByTime(9_000);
    expect(api.importValidationStatus).toHaveBeenCalledTimes(1);
  });

  it('handles the real import as fire-and-forget without polling a status route', () => {
    api.startImport = vi.fn(() =>
      of({ job_id: 'job-2', file_name: 'administrators.xlsx', file_size: '1024' }),
    );
    api.importValidationStatus = vi.fn(() => of(statusResponse('QUEUED')));
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.importFile();

    expect(api.startImport).toHaveBeenCalledTimes(1);
    expect(component.importDispatch()?.job_id).toBe('job-2');

    // There is no import status route — nothing may be polled after dispatch.
    vi.advanceTimersByTime(30_000);
    expect(api.importValidationStatus).not.toHaveBeenCalled();
  });

  it('surfaces an import dispatch failure without a job id', () => {
    api.startImport = vi.fn(() => of<ImportDispatch | undefined>(undefined));
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.importFile();

    expect(component.importDispatch()).toBeNull();
    expect(component.importError()).toBe('errors.generic');
  });

  it('stops polling when the dialog is destroyed mid-poll', () => {
    api.startImportValidation = vi.fn(() =>
      of({
        job_id: 'job-9',
        status: 'PROCESSING' as const,
        file_name: 'administrators.xlsx',
        file_size: '1024',
      }),
    );
    api.importValidationStatus = vi.fn(() => of(statusResponse('PROCESSING')));
    component.onFileChange(changeEvent(file('administrators.xlsx', 1024)));
    component.validateFile();
    vi.advanceTimersByTime(0);
    expect(api.importValidationStatus).toHaveBeenCalledTimes(1);

    fixture.destroy();
    vi.advanceTimersByTime(30_000);

    expect(api.importValidationStatus).toHaveBeenCalledTimes(1);
  });

  it('translates custom title and override labels when provided', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ImportDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            api,
            titleKey: 'tenants.import.title',
            overrideLabelKey: 'tenants.import.overrideLabel',
          },
        },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImportDialogComponent);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('tenants.import.title');
    expect(root.textContent).toContain('tenants.import.overrideLabel');
    expect(root.textContent).not.toContain('export.import.title');
  });

  it('runs the host-supplied file validator instead of the admins rules', async () => {
    const fileValidator = vi.fn(() => 'tooLarge' as const);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ImportDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { api, fileValidator } },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImportDialogComponent);
    component = fixture.componentInstance;
    // A file the admins validator would happily accept.
    component.onFileChange(changeEvent(file('tenants.xlsx', 1024)));

    expect(fileValidator).toHaveBeenCalledTimes(1);
    expect(component.fileError()).toBe('export.import.errors.tooLarge');
  });

  describe('starter-spreadsheet link', () => {
    /**
     * Only four resources have a template on the backend
     * (`ImportTemplateController::TEMPLATES`). A caller without one must render
     * no affordance at all rather than a link that is guaranteed to 404.
     */
    const mount = async (
      data: Partial<ImportDialogData>,
      permissions: readonly PermissionKey[] = [IMPORT_TEMPLATE_PERMISSIONS.show],
    ): Promise<ImportDialogComponent> => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [ImportDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          provideRouter([]),
          // The real error interceptor: without it the component would see a raw
          // HttpErrorResponse (`status`) instead of the mapped `ApiError`
          // (`statusCode`) it actually branches on in production.
          provideHttpClient(withInterceptors([errorInterceptor])),
          provideHttpClientTesting(),
          { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), info: vi.fn() } },
          { provide: MAT_DIALOG_DATA, useValue: { api, ...data } },
          { provide: MatDialogRef, useValue: dialogRef },
        ],
      }).compileComponents();

      signInWith(permissions);
      fixture = TestBed.createComponent(ImportDialogComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      return component;
    };

    const link = (): HTMLButtonElement | null =>
      fixture.nativeElement.querySelector('[data-testid="import-template-download"]');

    it('renders no link for a resource the backend ships no template for', async () => {
      await mount({});

      expect(component.canDownloadTemplate()).toBe(false);
      expect(link()).toBeNull();
    });

    it('renders no link without the import-templates.show permission', async () => {
      await mount({ templateKey: 'users' }, []);

      expect(component.canDownloadTemplate()).toBe(false);
      expect(link()).toBeNull();
    });

    it('fetches the template through the API so the bearer token is attached', async () => {
      await mount({ templateKey: 'users' });

      expect(link()).not.toBeNull();
      component.downloadTemplate();

      const http = TestBed.inject(HttpTestingController);
      const request = http.expectOne(apiUrl('/import-templates/users'));
      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('blob');
      request.flush(new Blob(['xlsx']));

      expect(component.templateDownloading()).toBe(false);
      expect(component.templateError()).toBeNull();
      http.verify();
    });

    /** A missing `.xlsx` in `public/import-templates/` is a deployment gap. */
    it('names the 404 as a missing template rather than a generic failure', async () => {
      await mount({ templateKey: 'tenants' });
      component.downloadTemplate();

      const http = TestBed.inject(HttpTestingController);
      // The interceptor decodes a download error body asynchronously. The
      // component still chooses the message from its HTTP status.
      http
        .expectOne(apiUrl('/import-templates/tenants'))
        .flush(
          new Blob([JSON.stringify({ success: false, statusCode: 404, message: 'Not found' })]),
          { status: 404, statusText: 'Not Found' },
        );

      await vi.waitFor(() =>
        expect(component.templateError()).toBe('export.import.template.missing'),
      );
      expect(component.templateDownloading()).toBe(false);
      http.verify();
    });

    it('ignores a second click while a download is already in flight', async () => {
      await mount({ templateKey: 'admins' });
      component.downloadTemplate();
      component.downloadTemplate();

      const http = TestBed.inject(HttpTestingController);
      http.expectOne(apiUrl('/import-templates/admins')).flush(new Blob(['xlsx']));
      http.verify();
    });
  });
});

function file(name: string, size: number): File {
  const file = new File(['x'], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function changeEvent(file: File): Event {
  const input = document.createElement('input');
  Object.defineProperty(input, 'files', { value: [file] });
  return { target: input } as unknown as Event;
}

function inputEvent(value: string): Event {
  return { target: { value } } as unknown as Event;
}

function statusResponse(status: ExportJobStatusResponse['status']): ExportJobStatusResponse {
  return {
    job_id: 'job-9',
    status,
    requested_at: '2026-08-17T10:00:00+00:00',
    completed_at: null,
  };
}
