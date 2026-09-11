import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { authTokenInterceptor } from '@core/interceptors/auth-token.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { apiUrl } from '../../../testing/api-url';
import { PresignedUploadService } from './presigned-upload.service';
import {
  PRESIGNED_UPLOAD_LIMITS,
  PRESIGNED_UPLOAD_MODELS,
  PRESIGNED_UPLOAD_PATH,
  PRESIGNED_UPLOAD_PERMISSION,
  PresignedUploadModel,
} from './presigned-upload.types';

const STORAGE_URL = 'https://bucket.s3.eu-west-1.amazonaws.com/temp/a.png?X-Amz-Signature=deadbeef';
const STORAGE_URL_2 = 'https://bucket.s3.eu-west-1.amazonaws.com/temp/b.png?X-Amz-Signature=cafe';

describe('PresignedUploadService', () => {
  let service: PresignedUploadService;
  let http: HttpTestingController;
  let destroyRef: TestDestroyRef;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // The real auth interceptor, with a real credential in the session, so
        // "no Authorization reaches the storage host" is an assertion about the
        // production chain and not about an empty one.
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    TestBed.inject(SessionStore).setCredential({
      token: 'secret',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });

    service = TestBed.inject(PresignedUploadService);
    http = TestBed.inject(HttpTestingController);
    destroyRef = new TestDestroyRef();
  });

  afterEach(() => http.verify());

  // ---------------------------------------------------------------------------
  // Contract
  // ---------------------------------------------------------------------------

  it('references the generated uploads.generate permission key', () => {
    expect(PRESIGNED_UPLOAD_PERMISSION).toBe('uploads.generate');
  });

  it('pins the admin model allow-list to the eight models the FormRequest names', () => {
    expect([...PRESIGNED_UPLOAD_MODELS]).toEqual([
      'Admin',
      'User',
      'Tenant',
      'TenantAdmin',
      'Vendor',
      'VendorDocument',
      'SupportTicket',
      'CoreConfig',
    ]);
  });

  it('POSTs the single shape to presigned-upload and omits upload_group_uuid when absent', () => {
    service.upload(png('avatar.png', 1_024), { model: 'Admin' }, destroyRef);

    const mint = http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH));

    expect(mint.request.method).toBe('POST');
    expect(mint.request.url).toBe(apiUrl('presigned-upload'));
    expect(mint.request.body).toEqual({
      model: 'Admin',
      file_name: 'avatar.png',
      file_type: 'image/png',
      file_size: 1_024,
    });
    expect('upload_group_uuid' in (mint.request.body as object)).toBe(false);

    mint.flush(envelope(minted(STORAGE_URL)));
    http.expectOne(STORAGE_URL).flush('');
  });

  it('sends upload_group_uuid when the caller supplies one', () => {
    service.upload(
      png('avatar.png', 10),
      { model: 'Vendor', uploadGroupUuid: '3f0d0b2e-0000-4000-8000-000000000000' },
      destroyRef,
    );

    const mint = http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH));
    expect((mint.request.body as { upload_group_uuid?: string }).upload_group_uuid).toBe(
      '3f0d0b2e-0000-4000-8000-000000000000',
    );

    mint.flush(envelope(minted(STORAGE_URL)));
    http.expectOne(STORAGE_URL).flush('');
  });

  it('POSTs the batch shape for more than one file', () => {
    service.upload([png('a.png', 10), png('b.png', 20)], { model: 'SupportTicket' }, destroyRef);

    const mint = http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH));

    expect(mint.request.method).toBe('POST');
    expect(mint.request.body).toEqual({
      model: 'SupportTicket',
      files: [
        { file_name: 'a.png', file_type: 'image/png', file_size: 10 },
        { file_name: 'b.png', file_type: 'image/png', file_size: 20 },
      ],
    });

    mint.flush(
      envelope({
        files: [minted(STORAGE_URL), minted(STORAGE_URL_2)],
        expires_at: future(),
        count: 2,
      }),
    );

    http.expectOne(STORAGE_URL).flush('');
    http.expectOne(STORAGE_URL_2).flush('');
  });

  // ---------------------------------------------------------------------------
  // Client-side gates (UX only — the server re-validates)
  // ---------------------------------------------------------------------------

  it('refuses a model outside the allow-list before issuing any request', () => {
    const handle = service.upload(
      png('a.png', 10),
      { model: 'Product' as unknown as PresignedUploadModel },
      destroyRef,
    );

    http.expectNone(apiUrl(PRESIGNED_UPLOAD_PATH));
    expect(handle.files()[0]?.phase).toBe('error');
    expect(handle.files()[0]?.error?.errors?.['model']).toEqual(['uploads.errors.model']);
  });

  it('refuses an oversize file, an over-long name and a disallowed MIME type', () => {
    const oversize = service.upload(
      png('big.png', PRESIGNED_UPLOAD_LIMITS.maxFileSizeBytes + 1),
      { model: 'Admin' },
      destroyRef,
    );
    const longName = service.upload(
      png(`${'x'.repeat(PRESIGNED_UPLOAD_LIMITS.maxFileNameLength + 1)}.png`, 10),
      { model: 'Admin' },
      destroyRef,
    );
    const badMime = service.upload(
      file('doc.pdf', 10, 'application/pdf'),
      { model: 'VendorDocument' },
      destroyRef,
    );

    http.expectNone(apiUrl(PRESIGNED_UPLOAD_PATH));

    expect(oversize.files()[0]?.error?.errors?.['file_size']).toEqual(['uploads.errors.fileSize']);
    expect(longName.files()[0]?.error?.errors?.['file_name']).toEqual(['uploads.errors.fileName']);
    // PDF is rejected because ModelRegistry::getAllowedMimeTypes() returns the
    // image list for every model — see the MIME discrepancy in the feature doc.
    expect(badMime.files()[0]?.error?.errors?.['file_type']).toEqual(['uploads.errors.fileType']);
  });

  it('refuses a batch larger than MAX_BATCH_SIZE', () => {
    const files = Array.from({ length: PRESIGNED_UPLOAD_LIMITS.maxBatchSize + 1 }, (_, i) =>
      png(`f${i}.png`, 10),
    );

    const handle = service.upload(files, { model: 'Admin' }, destroyRef);

    http.expectNone(apiUrl(PRESIGNED_UPLOAD_PATH));
    expect(handle.aggregate().failed).toBe(PRESIGNED_UPLOAD_LIMITS.maxBatchSize + 1);
    expect(handle.files()[0]?.error?.errors?.['files']).toEqual(['uploads.errors.batchSize']);
  });

  // ---------------------------------------------------------------------------
  // Server errors
  // ---------------------------------------------------------------------------

  it('surfaces indexed 422 field errors back to the matching file', () => {
    const handle = service.upload(
      [png('a.png', 10), png('b.png', 20)],
      { model: 'Admin' },
      destroyRef,
    );

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(
      {
        success: false,
        statusCode: 422,
        message: 'The given data was invalid.',
        errors: { 'files.0.file_type': ['The selected file type is invalid.'] },
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );

    expect(handle.error()?.statusCode).toBe(422);
    expect(handle.files()[0]?.error?.errors?.['file_type']).toEqual([
      'The selected file type is invalid.',
    ]);
    expect(handle.files()[1]?.error?.errors).toBeUndefined();
    expect(handle.files().every((f) => f.phase === 'error')).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // The storage PUT
  // ---------------------------------------------------------------------------

  it('PUTs to the signed URL with the declared Content-Type and no Authorization header', () => {
    service.upload(png('avatar.png', 1_024), { model: 'Admin' }, destroyRef);

    const mint = http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH));
    // The admin credential does ride on our own API call…
    expect(mint.request.headers.get('Authorization')).toBe('Bearer secret');
    mint.flush(envelope(minted(STORAGE_URL, { file_type: 'image/png' })));

    const put = http.expectOne(STORAGE_URL);

    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('Content-Type')).toBe('image/png');
    // …and never on the storage host's.
    expect(put.request.headers.has('Authorization')).toBe(false);
    expect(put.request.reportProgress).toBe(true);
    expect(put.request.context.get(SKIP_GLOBAL_LOADING)).toBe(true);

    put.flush('');
  });

  it('reports upload progress and finishes with a result carrying no signed URL', () => {
    const handle = service.upload(png('avatar.png', 1_000), { model: 'Admin' }, destroyRef);

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(envelope(minted(STORAGE_URL)));

    const put = http.expectOne(STORAGE_URL);
    put.event({ type: 1, loaded: 500, total: 1_000 });
    expect(handle.files()[0]?.progress).toBe(50);
    expect(handle.files()[0]?.phase).toBe('uploading');

    put.flush('');

    expect(handle.files()[0]?.phase).toBe('done');
    expect(handle.aggregate().settled).toBe(true);

    const result = handle.results()[0];
    expect(result?.s3_key).toBe('temp/Admin/1/admins/uuid/file.png');
    expect(result).not.toHaveProperty('upload_url');
    expect(Object.keys(result ?? {})).not.toContain('upload_url');
    expect(JSON.stringify(handle.files())).not.toContain('X-Amz-Signature');
  });

  // ---------------------------------------------------------------------------
  // Cancellation and teardown
  // ---------------------------------------------------------------------------

  it('cancel() aborts the in-flight transfer and marks the file cancelled', () => {
    const handle = service.upload(png('avatar.png', 10), { model: 'Admin' }, destroyRef);

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(envelope(minted(STORAGE_URL)));
    const put = http.expectOne(STORAGE_URL);

    handle.cancel(handle.files()[0]?.id as string);

    expect(put.cancelled).toBe(true);
    expect(handle.files()[0]?.phase).toBe('cancelled');
  });

  it('destroying the owning component unsubscribes every transfer', () => {
    const handle = service.upload(png('avatar.png', 10), { model: 'Admin' }, destroyRef);

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(envelope(minted(STORAGE_URL)));
    const put = http.expectOne(STORAGE_URL);

    destroyRef.destroy();

    expect(put.cancelled).toBe(true);
    expect(handle.files()[0]?.phase).toBe('cancelled');
  });

  // ---------------------------------------------------------------------------
  // Expiry
  // ---------------------------------------------------------------------------

  it('never PUTs against an already-expired signature', () => {
    const handle = service.upload(png('avatar.png', 10), { model: 'Admin' }, destroyRef);

    http
      .expectOne(apiUrl(PRESIGNED_UPLOAD_PATH))
      .flush(envelope(minted(STORAGE_URL, { expires_at: past() })));

    http.expectNone(STORAGE_URL);
    expect(handle.files()[0]?.phase).toBe('expired');
  });

  it('maps a 403 from the storage host to expired, and retry mints a brand-new URL', () => {
    const handle = service.upload(png('avatar.png', 10), { model: 'Admin' }, destroyRef);

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(envelope(minted(STORAGE_URL)));
    http
      .expectOne(STORAGE_URL)
      .flush('<Error><Code>AccessDenied</Code></Error>', { status: 403, statusText: 'Forbidden' });

    expect(handle.files()[0]?.phase).toBe('expired');

    handle.retry(handle.files()[0]?.id as string);

    // A second mint, not a replay of the dead signature.
    const remint = http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH));
    expect(remint.request.method).toBe('POST');
    remint.flush(envelope(minted(STORAGE_URL_2)));

    http.expectNone(STORAGE_URL);
    http.expectOne(STORAGE_URL_2).flush('');

    expect(handle.files()[0]?.phase).toBe('done');
  });

  // ---------------------------------------------------------------------------
  // Batch partial failure
  // ---------------------------------------------------------------------------

  it('reports per-file outcomes when one file in a batch fails', () => {
    const handle = service.upload(
      [png('a.png', 10), png('b.png', 20)],
      { model: 'Admin' },
      destroyRef,
    );

    http.expectOne(apiUrl(PRESIGNED_UPLOAD_PATH)).flush(
      envelope({
        files: [minted(STORAGE_URL), minted(STORAGE_URL_2, { s3_key: 'temp/b.png' })],
        expires_at: future(),
        count: 2,
      }),
    );

    http.expectOne(STORAGE_URL).flush('');
    http
      .expectOne(STORAGE_URL_2)
      .flush('boom', { status: 500, statusText: 'Internal Server Error' });

    expect(handle.files().map((f) => f.phase)).toEqual(['done', 'error']);
    expect(handle.files()[1]?.error?.message).toBe('uploads.errors.storage');
    expect(handle.aggregate()).toMatchObject({ total: 2, done: 1, failed: 1, settled: true });
    expect(handle.results()).toHaveLength(1);
  });
});

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function file(name: string, size: number, type: string): File {
  return new File([new Uint8Array(size)], name, { type });
}

function png(name: string, size: number): File {
  return file(name, size, 'image/png');
}

function future(): string {
  return new Date(Date.now() + 10 * 60_000).toISOString();
}

function past(): string {
  return new Date(Date.now() - 60_000).toISOString();
}

/** The wire shape of `PresignedUrlResult::toArray()`, signed URL included. */
function minted(uploadUrl: string, overrides: Record<string, unknown> = {}) {
  return {
    upload_url: uploadUrl,
    s3_key: 'temp/Admin/1/admins/uuid/file.png',
    expires_at: future(),
    file_name: 'avatar.png',
    file_type: 'image/png',
    file_size_bytes: 1_024,
    upload_session_id: 7,
    upload_group_uuid: '3f0d0b2e-0000-4000-8000-000000000000',
    ...overrides,
  };
}

function envelope(data: unknown) {
  return { success: true, statusCode: 200, data };
}

class TestDestroyRef implements DestroyRef {
  private callbacks: Array<() => void> = [];
  readonly destroyed = false;

  onDestroy(callback: () => void): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter((registered) => registered !== callback);
    };
  }

  destroy(): void {
    [...this.callbacks].forEach((callback) => callback());
    this.callbacks = [];
  }
}
