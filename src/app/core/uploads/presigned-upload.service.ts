import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  HttpEventType,
  HttpHeaders,
} from '@angular/common/http';
import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, Subscription, takeUntil } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SKIP_FORBIDDEN_TOAST, mapHttpError } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import {
  MintedPresignedUrl,
  PRESIGNED_UPLOAD_ERROR_KEYS,
  PRESIGNED_UPLOAD_LIMITS,
  PRESIGNED_UPLOAD_MIME_TYPES,
  PRESIGNED_UPLOAD_PATH,
  PresignedUploadAggregate,
  PresignedUploadBatchRequest,
  PresignedUploadBatchResponse,
  PresignedUploadFileState,
  PresignedUploadOptions,
  PresignedUploadResult,
  PresignedUploadSingleRequest,
  isPresignedUploadModel,
} from './presigned-upload.types';

/**
 * The one boundary through which the admin dashboard mints S3 signatures and
 * pushes bytes at the storage host. Components never touch `HttpClient`
 * (hard rule 9), and nothing outside this file ever sees a signed URL.
 *
 * Backend contract (read, not assumed):
 *   `Modules/Core/routes/tenant-api.php:53-59`
 *   `Modules/Core/App/Http/Controllers/Admin/PresignedUploadController.php:23-72`
 *   `Modules/Core/App/Http/Requests/PresignedUpload/BaseGeneratePresignedUploadRequest.php:15-68`
 *   `Modules/Core/App/Services/PresignedUpload/PresignedUploadService.php:120-134`
 *
 * ### Why the storage PUT is hand-rolled rather than routed through `ApiClient`
 *
 * `ApiClient` prefixes `environment.apiBaseUrl` and unwraps the
 * `{success, statusCode, data}` envelope. The storage host speaks neither. More
 * importantly the request must carry **exactly** the headers the signature was
 * computed over: the backend signs a `PutObject` command with `ContentType` and
 * `ContentLength` (`PresignedUploadService.php:124-129`), so we set
 * `Content-Type` to the declared `file_type` and let the browser derive
 * `Content-Length` from the `File` body. Any extra, missing or altered signed
 * header makes S3 answer `SignatureDoesNotMatch`.
 *
 * ### Why no bearer token can reach the storage host
 *
 * `authTokenInterceptor` stamps `Authorization` only when
 * `isApiRequest(request)` is true, and that helper compares the request's
 * **origin and path prefix** against the configured API root
 * (`core/interceptors/api-request.ts:33-43`). A presigned URL points at the
 * bucket host, so the interceptor short-circuits before the header is added —
 * see `auth-token.interceptor.ts:41-44`. The same gate excludes the locale,
 * loading and error interceptors. We additionally set `SKIP_GLOBAL_LOADING`
 * and `SKIP_FORBIDDEN_TOAST` on the context so that a deployment which ever
 * proxies storage through the API origin still keeps this background transfer
 * out of the global progress bar and the 403 toast — matching how
 * `ExportJobService` treats background work.
 */
@Injectable({ providedIn: 'root' })
export class PresignedUploadService {
  private readonly api = inject(ApiClient);
  private readonly http = inject(HttpClient);
  /** Root `DestroyRef`; never destroyed, used only as a default. */
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Validates, mints and uploads. Returns a handle whose signals drive the UI
   * and whose `cancel`/`retry` methods drive recovery. Nothing is shared
   * between calls, so two concurrent uploads never clobber each other's state.
   *
   * @param destroyRef pass the calling component's `DestroyRef` so tearing the
   * component down aborts every in-flight transfer.
   */
  upload(
    files: File | readonly File[],
    options: PresignedUploadOptions,
    destroyRef?: DestroyRef,
  ): PresignedUploadHandle {
    const handle = new PresignedUploadHandle(
      Array.isArray(files) ? [...(files as readonly File[])] : [files as File],
      options,
      this.api,
      this.http,
      destroyRef ?? this.destroyRef,
    );

    handle.start();

    return handle;
  }
}

interface TrackedFile {
  readonly id: string;
  readonly file: File;
  readonly cancel$: Subject<void>;
  subscription?: Subscription;
}

/**
 * One upload run. Public surface is signals plus `cancel`/`cancelAll`/`retry`;
 * `results()` yields only backend-required metadata.
 */
export class PresignedUploadHandle {
  private readonly tracked: TrackedFile[];
  private readonly state = signal<readonly PresignedUploadFileState[]>([]);
  private readonly mintError = signal<ApiError | null>(null);

  /** Per-file lifecycle, in the order the caller supplied the files. */
  readonly files: Signal<readonly PresignedUploadFileState[]> = this.state.asReadonly();

  /**
   * The last error that failed the *mint* call as a whole (a 422 naming
   * `model`, a 403, a 500). Per-file field errors are on the file states.
   */
  readonly error: Signal<ApiError | null> = this.mintError.asReadonly();

  /**
   * Metadata for the files that landed. Safe to persist and to submit with an
   * entity payload — there is no `upload_url` in it.
   */
  readonly results: Signal<readonly PresignedUploadResult[]> = computed(() =>
    this.state()
      .filter((file) => file.phase === 'done' && file.result)
      .map((file) => file.result as PresignedUploadResult),
  );

  readonly aggregate: Signal<PresignedUploadAggregate> = computed(() => {
    const states = this.state();
    const count = (phase: PresignedUploadFileState['phase']) =>
      states.filter((file) => file.phase === phase).length;

    const inFlight = states.filter(
      (file) =>
        file.phase === 'validating' || file.phase === 'minting' || file.phase === 'uploading',
    ).length;

    return {
      total: states.length,
      done: count('done'),
      failed: count('error'),
      cancelled: count('cancelled'),
      expired: count('expired'),
      inFlight,
      settled: inFlight === 0,
      progress: states.length
        ? Math.round(states.reduce((sum, file) => sum + file.progress, 0) / states.length)
        : 0,
    };
  });

  constructor(
    files: readonly File[],
    private readonly options: PresignedUploadOptions,
    private readonly api: ApiClient,
    private readonly http: HttpClient,
    private readonly destroyRef: DestroyRef,
  ) {
    this.tracked = files.map((file, index) => ({
      id: `${index}:${file.name}`,
      file,
      cancel$: new Subject<void>(),
    }));

    this.state.set(
      this.tracked.map((entry, index) => ({
        id: entry.id,
        index,
        fileName: entry.file.name,
        fileType: entry.file.type,
        fileSize: entry.file.size,
        phase: 'idle' as const,
        progress: 0,
      })),
    );

    // Destroying the owning component must abort every socket, not merely stop
    // updating signals nobody reads any more.
    this.destroyRef.onDestroy(() => this.cancelAll());
  }

  /** Called by the service; idempotent per handle. */
  start(): void {
    this.run(this.tracked.map((entry) => entry.id));
  }

  /** Aborts one in-flight file and parks it in `cancelled`. */
  cancel(id: string): void {
    const entry = this.tracked.find((file) => file.id === id);
    if (!entry || this.isTerminal(id)) {
      return;
    }

    entry.cancel$.next();
    entry.subscription?.unsubscribe();
    entry.subscription = undefined;
    this.patch(id, { phase: 'cancelled', progress: 0 });
  }

  /** Aborts everything still moving. Files already `done` are left alone. */
  cancelAll(): void {
    this.tracked.forEach((entry) => this.cancel(entry.id));
  }

  /**
   * Re-runs one file from validation.
   *
   * This always mints a **brand-new** signature. An expired URL is never
   * refreshed, retried or replayed: the signature is computed over a fixed
   * deadline (`PresignedUploadService.php:132`), so a stale one can only ever
   * produce another 403.
   */
  retry(id: string): void {
    if (!this.tracked.some((entry) => entry.id === id)) {
      return;
    }

    this.patch(id, { phase: 'idle', progress: 0, error: undefined, result: undefined });
    this.run([id]);
  }

  /** Retries every file that did not land. */
  retryFailed(): void {
    const ids = this.state()
      .filter(
        (file) =>
          file.phase === 'error' || file.phase === 'expired' || file.phase === 'cancelled',
      )
      .map((file) => file.id);

    ids.forEach((id) => {
      this.patch(id, { phase: 'idle', progress: 0, error: undefined, result: undefined });
    });

    this.run(ids);
  }

  // ---------------------------------------------------------------------------
  // Pipeline
  // ---------------------------------------------------------------------------

  private run(ids: readonly string[]): void {
    if (ids.length === 0) {
      return;
    }

    this.mintError.set(null);

    // Client validation is UX only — the server re-validates every field
    // (`BaseGeneratePresignedUploadRequest::rules()`). Its value is refusing to
    // spend a round trip, and a 5 MB transfer, on a request that cannot pass.
    ids.forEach((id) => this.patch(id, { phase: 'validating' }));

    if (!isPresignedUploadModel(this.options.model)) {
      // Rejected before any request leaves the browser: `model` is
      // `Rule::in($supportedModels)` and the admin surface's list is fixed
      // (`GeneratePresignedUploadRequest.php:13`).
      ids.forEach((id) =>
        this.fail(id, this.clientError({ model: [PRESIGNED_UPLOAD_ERROR_KEYS.model] })),
      );
      return;
    }

    if (ids.length > PRESIGNED_UPLOAD_LIMITS.maxBatchSize) {
      ids.forEach((id) =>
        this.fail(id, this.clientError({ files: [PRESIGNED_UPLOAD_ERROR_KEYS.batchSize] })),
      );
      return;
    }

    const admitted: string[] = [];

    for (const id of ids) {
      const entry = this.tracked.find((file) => file.id === id);
      if (!entry) {
        continue;
      }

      const violation = validateFile(entry.file);
      if (violation) {
        this.fail(id, this.clientError(violation));
        continue;
      }

      admitted.push(id);
    }

    if (admitted.length === 0) {
      return;
    }

    this.mint(admitted);
  }

  private mint(ids: readonly string[]): void {
    ids.forEach((id) => this.patch(id, { phase: 'minting' }));

    const request$ = ids.length === 1 ? this.mintSingle(ids[0] as string) : this.mintBatch(ids);

    // `takeUntilDestroyed` is the leak guard: even if a caller forgets to
    // cancel, component teardown completes the stream. The per-file `cancel$`
    // subjects handle the explicit case.
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (minted) => {
        minted.forEach((url, position) => {
          const id = ids[position];
          if (id) {
            this.push(id, url);
          }
        });
      },
      error: (error: unknown) => this.failMint(ids, error),
    });
  }

  private mintSingle(id: string): Observable<MintedPresignedUrl[]> {
    const entry = this.tracked.find((file) => file.id === id);
    const file = entry?.file as File;

    const body: PresignedUploadSingleRequest = {
      model: this.options.model,
      file_name: file.name,
      file_type: file.type,
      file_size: file.size,
      // `upload_group_uuid` is `nullable` — omit the key entirely rather than
      // sending `null`, so the server mints one (`PresignedUploadService.php:29`).
      ...(this.options.uploadGroupUuid ? { upload_group_uuid: this.options.uploadGroupUuid } : {}),
    };

    return new Observable<MintedPresignedUrl[]>((subscriber) => {
      const inner = this.api
        .post<MintedPresignedUrl>(PRESIGNED_UPLOAD_PATH, body)
        .pipe(takeUntil(entry?.cancel$ ?? new Subject<void>()))
        .subscribe({
          next: (result) => subscriber.next(result ? [result] : []),
          error: (error: unknown) => subscriber.error(error),
          complete: () => subscriber.complete(),
        });

      return () => inner.unsubscribe();
    });
  }

  private mintBatch(ids: readonly string[]): Observable<MintedPresignedUrl[]> {
    const body: PresignedUploadBatchRequest = {
      model: this.options.model,
      files: ids.map((id) => {
        const file = this.tracked.find((entry) => entry.id === id)?.file as File;
        return { file_name: file.name, file_type: file.type, file_size: file.size };
      }),
      ...(this.options.uploadGroupUuid ? { upload_group_uuid: this.options.uploadGroupUuid } : {}),
    };

    return new Observable<MintedPresignedUrl[]>((subscriber) => {
      const inner = this.api
        .post<PresignedUploadBatchResponse>(PRESIGNED_UPLOAD_PATH, body)
        .subscribe({
          next: (response) => subscriber.next(response?.files ?? []),
          error: (error: unknown) => subscriber.error(error),
          complete: () => subscriber.complete(),
        });

      return () => inner.unsubscribe();
    });
  }

  /**
   * PUTs the bytes. One file failing here touches nothing else: each transfer
   * owns its own subscription and its own slice of state, so a batch reports
   * per-file outcomes rather than collapsing on the first 403.
   */
  private push(id: string, minted: MintedPresignedUrl): void {
    const entry = this.tracked.find((file) => file.id === id);
    if (!entry || this.isTerminal(id)) {
      return;
    }

    if (hasExpired(minted.expires_at)) {
      // Never attempt a transfer against a dead signature — `retry()` mints
      // a fresh one instead.
      this.expire(id);
      return;
    }

    this.patch(id, { phase: 'uploading', progress: 0 });

    const context = new HttpContext()
      .set(SKIP_GLOBAL_LOADING, true)
      .set(SKIP_FORBIDDEN_TOAST, true);

    entry.subscription = this.http
      .put(minted.upload_url, entry.file, {
        // Exactly the signed header set: `Content-Type` matching the declared
        // `file_type`, and `Content-Length` supplied by the browser from the
        // `File` body. Nothing added, nothing removed.
        headers: new HttpHeaders({ 'Content-Type': minted.file_type ?? entry.file.type }),
        context,
        observe: 'events',
        reportProgress: true,
        responseType: 'text',
      })
      .pipe(takeUntil(entry.cancel$), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress) {
            const total = event.total ?? entry.file.size;
            this.patch(id, {
              progress: total ? Math.min(100, Math.round((event.loaded / total) * 100)) : 0,
            });
            return;
          }

          if (event.type === HttpEventType.Response) {
            // `stripUrl` is what keeps the signature out of the public surface.
            this.patch(id, { phase: 'done', progress: 100, result: stripUrl(minted) });
          }
        },
        error: (error: unknown) => {
          // S3 answers 403 for an expired or otherwise invalid signature. That
          // is recoverable by re-minting, so it gets the `expired` phase and
          // its dedicated retry affordance rather than a dead-end error.
          if (error instanceof HttpErrorResponse && error.status === 403) {
            this.expire(id);
            return;
          }

          this.fail(id, {
            statusCode: error instanceof HttpErrorResponse ? error.status : 0,
            message: PRESIGNED_UPLOAD_ERROR_KEYS.storage,
          });
        },
      });
  }

  // ---------------------------------------------------------------------------
  // Error mapping
  // ---------------------------------------------------------------------------

  /**
   * Fans a failed mint out over the files it covered.
   *
   * A 422 from the batch shape names fields as `files.N.file_type`, where `N`
   * indexes the request's `files` array — which is `ids`, not the handle's full
   * file list, because a retry mints a subset. Keys without an index
   * (`model`, `upload_group_uuid`, `files`) apply to every file in the call.
   */
  private failMint(ids: readonly string[], error: unknown): void {
    const apiError = toApiError(error);
    this.mintError.set(apiError);

    const fields = apiError.errors ?? {};

    ids.forEach((id, position) => {
      const scoped: Record<string, string[]> = {};

      for (const [key, messages] of Object.entries(fields)) {
        const indexed = /^files\.(\d+)\.(.+)$/.exec(key);

        if (indexed) {
          if (Number(indexed[1]) === position) {
            scoped[indexed[2] as string] = messages;
          }
          continue;
        }

        scoped[key] = messages;
      }

      // `errors` is rebuilt, never spread through: a sibling's
      // `files.1.file_type` must not surface on file 0's state.
      const { errors: _ignored, ...rest } = apiError;

      this.fail(id, {
        ...rest,
        ...(Object.keys(scoped).length > 0 ? { errors: scoped } : {}),
      });
    });
  }

  private clientError(errors: Record<string, string[]>): ApiError {
    // Shaped like a server 422 on purpose, so a consumer's field-error renderer
    // does not need two code paths.
    return {
      statusCode: 422,
      message: Object.values(errors)[0]?.[0] ?? PRESIGNED_UPLOAD_ERROR_KEYS.fileType,
      errors,
    };
  }

  private fail(id: string, error: ApiError): void {
    this.patch(id, { phase: 'error', progress: 0, error });
  }

  private expire(id: string): void {
    this.patch(id, {
      phase: 'expired',
      progress: 0,
      error: { statusCode: 403, message: PRESIGNED_UPLOAD_ERROR_KEYS.expired },
    });
  }

  private isTerminal(id: string): boolean {
    const phase = this.state().find((file) => file.id === id)?.phase;
    return phase === 'done' || phase === 'cancelled';
  }

  private patch(id: string, changes: Partial<PresignedUploadFileState>): void {
    this.state.update((states) =>
      states.map((file) => (file.id === id ? { ...file, ...changes } : file)),
    );
  }
}

/**
 * Mirrors the server's per-file rules
 * (`BaseGeneratePresignedUploadRequest.php:31-51`) so an impossible request is
 * refused before it costs a round trip. Returns the 422-shaped field errors, or
 * `undefined` when the file passes.
 */
function validateFile(file: File): Record<string, string[]> | undefined {
  if (file.name.length > PRESIGNED_UPLOAD_LIMITS.maxFileNameLength) {
    return { file_name: [PRESIGNED_UPLOAD_ERROR_KEYS.fileName] };
  }

  if (!(PRESIGNED_UPLOAD_MIME_TYPES as readonly string[]).includes(file.type)) {
    return { file_type: [PRESIGNED_UPLOAD_ERROR_KEYS.fileType] };
  }

  if (file.size < 1 || file.size > PRESIGNED_UPLOAD_LIMITS.maxFileSizeBytes) {
    return { file_size: [PRESIGNED_UPLOAD_ERROR_KEYS.fileSize] };
  }

  return undefined;
}

/**
 * Drops `upload_url`. Deliberately rebuilt field by field rather than
 * destructured-and-spread so that a future backend field cannot ride along
 * into a persisted payload unnoticed.
 */
function stripUrl(minted: MintedPresignedUrl): PresignedUploadResult {
  return {
    s3_key: minted.s3_key,
    expires_at: minted.expires_at,
    ...(minted.file_name !== undefined ? { file_name: minted.file_name } : {}),
    ...(minted.file_type !== undefined ? { file_type: minted.file_type } : {}),
    ...(minted.file_size_bytes !== undefined ? { file_size_bytes: minted.file_size_bytes } : {}),
    ...(minted.upload_session_id !== undefined
      ? { upload_session_id: minted.upload_session_id }
      : {}),
    ...(minted.upload_group_uuid !== undefined
      ? { upload_group_uuid: minted.upload_group_uuid }
      : {}),
  };
}

/** `expires_at` is ISO-8601 from `Carbon::toIso8601String()`. */
function hasExpired(expiresAt: string): boolean {
  const deadline = Date.parse(expiresAt);
  return Number.isFinite(deadline) && deadline <= Date.now();
}

/**
 * The mint call goes through `ApiClient`, so in the running application the
 * error interceptor has already produced an `ApiError` (field errors and all).
 * Falling back to the interceptor's own `mapHttpError` keeps the 422 field
 * mapping identical when this service is exercised without the interceptor
 * chain — a unit test, or a future caller that bypasses it.
 */
function toApiError(error: unknown): ApiError {
  if (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return error as ApiError;
  }

  if (error instanceof HttpErrorResponse) {
    return mapHttpError(error);
  }

  return { statusCode: 0, message: 'errors.generic' };
}
