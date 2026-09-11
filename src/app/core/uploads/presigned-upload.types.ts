import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';

/**
 * Contract types for `POST /api/tenant/v1/presigned-upload`.
 *
 * Every value here was read off backend source, never off prose docs:
 *
 * - route + verb            `Modules/Core/routes/tenant-api.php:53-59`
 * - permission middleware   `Modules/Core/App/Http/Controllers/Admin/PresignedUploadController.php:23`
 * - request shapes          `Modules/Core/App/Http/Requests/PresignedUpload/BaseGeneratePresignedUploadRequest.php:15-68`
 * - admin model allow-list  `Modules/Core/App/Http/Requests/Admin/PresignedUpload/GeneratePresignedUploadRequest.php:11-14`
 * - limits                  `Modules/Core/App/Constants/PresignedUploadConstants.php:9-16`
 * - MIME allow-list         `Modules/Core/App/Services/PresignedUpload/ModelRegistry.php:75-78`
 * - response payload        `Modules/Core/App/DTOs/PresignedUpload/PresignedUrlResult.php:25-52`
 * - batch envelope          `PresignedUploadController.php:38-44`
 */

/** Path relative to `environment.apiBaseUrl`. Verified: `tenant-api.php:58`. */
export const PRESIGNED_UPLOAD_PATH = 'presigned-upload';

/**
 * Generated key, never hand-written (hard rule 7). The controller applies
 * `permission:uploads.generate` to `generate`
 * (`PresignedUploadController.php:23`).
 */
export const PRESIGNED_UPLOAD_PERMISSION: PermissionKey = 'uploads.generate';

/**
 * The admin surface's model allow-list, verbatim from
 * `GeneratePresignedUploadRequest::allowedModels()` (`:13`).
 *
 * The request intersects this with `ModelRegistry::getSupportedModels()`
 * (`BaseGeneratePresignedUploadRequest.php:76-79`), so a model listed here
 * still 422s if its Eloquent class has no `FILES_DIRECTORY` constant. That
 * intersection is a server-side detail we cannot observe, which is one more
 * reason client validation is UX only.
 */
export const PRESIGNED_UPLOAD_MODELS = [
  'Admin',
  'User',
  'Tenant',
  'TenantAdmin',
  'Vendor',
  'VendorDocument',
  'SupportTicket',
  'CoreConfig',
] as const;

export type PresignedUploadModel = (typeof PRESIGNED_UPLOAD_MODELS)[number];

export function isPresignedUploadModel(value: string): value is PresignedUploadModel {
  return (PRESIGNED_UPLOAD_MODELS as readonly string[]).includes(value);
}

/** `PresignedUploadConstants.php:9-16`. */
export const PRESIGNED_UPLOAD_LIMITS = {
  /** `URL_EXPIRATION_MINUTES = 10` — the signature's whole lifetime. */
  urlExpirationMinutes: 10,
  /** `MAX_BATCH_SIZE = 10` — `files` array `max:10`. */
  maxBatchSize: 10,
  /** `MAX_FILE_NAME_LENGTH = 255`. */
  maxFileNameLength: 255,
  /** `MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024`. */
  maxFileSizeBytes: 5 * 1024 * 1024,
} as const;

/**
 * The **only** MIME types the backend accepts — for every model.
 *
 * `ModelRegistry::getAllowedMimeTypes(?string $modelName)`
 * (`ModelRegistry.php:75-78`) ignores its `$modelName` argument entirely and
 * unconditionally returns `PresignedUploadConstants::ALLOWED_IMAGE_MIME_TYPES`.
 * `ALLOWED_EMERGENCY_ATTACHMENT_MIME_TYPES` (pdf/doc/docx/xls/xlsx/ppt/pptx,
 * `PresignedUploadConstants.php:31-45`) is declared but referenced nowhere in
 * the module, so document models (`VendorDocument`, `SupportTicket`) can mint a
 * URL for an image and nothing else.
 *
 * We encode what the code does, not what the constant names imply. See the
 * "Backend limitations" section of
 * `admin-dashboard-frontend-documentation/features/presigned-upload.md`.
 */
export const PRESIGNED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/svg+xml',
  'image/webp',
] as const;

export type PresignedUploadMimeType = (typeof PRESIGNED_UPLOAD_MIME_TYPES)[number];

/** One `files[]` entry of the batch request (`BaseGeneratePresignedUploadRequest.php:52-68`). */
export interface PresignedUploadFileRequest {
  file_name: string;
  file_type: string;
  file_size: number;
}

/** Single-file request body (`BaseGeneratePresignedUploadRequest.php:16-51`). */
export interface PresignedUploadSingleRequest extends PresignedUploadFileRequest {
  model: PresignedUploadModel;
  /** Omitted entirely when absent — the field is `nullable`, and the server mints one. */
  upload_group_uuid?: string;
}

/** Batch request body. `files` and `file_name` are mutually `required_without`. */
export interface PresignedUploadBatchRequest {
  model: PresignedUploadModel;
  files: PresignedUploadFileRequest[];
  upload_group_uuid?: string;
}

/**
 * The metadata a consumer is allowed to keep: everything `PresignedUrlResult`
 * returns **except** `upload_url`.
 *
 * The signed URL is a bearer credential for the storage bucket. It never leaves
 * the in-flight lifecycle inside `PresignedUploadService` — not into a return
 * value, not into a signal, not into a log line.
 */
export interface PresignedUploadResult {
  /** The temp key to submit with the entity payload (`PresignedUrlResult.php:27`). */
  s3_key: string;
  /** ISO-8601, `Carbon::toIso8601String()` (`PresignedUrlResult.php:28`). */
  expires_at: string;
  file_name?: string;
  file_type?: string;
  file_size_bytes?: number;
  upload_session_id?: number;
  upload_group_uuid?: string;
}

/**
 * The wire shape, used only inside the service. `upload_url` is stripped before
 * anything crosses the public boundary.
 */
export interface MintedPresignedUrl extends PresignedUploadResult {
  upload_url: string;
}

/** Batch response `data` (`PresignedUploadController.php:39-43`). */
export interface PresignedUploadBatchResponse {
  files: MintedPresignedUrl[];
  expires_at: string;
  count: number;
}

/**
 * Per-file lifecycle.
 *
 * `expired` is distinct from `error` because it has a specific recovery: mint a
 * brand-new signature. A stale URL is never refreshed or replayed.
 */
export type PresignedUploadPhase =
  | 'idle'
  | 'validating'
  | 'minting'
  | 'uploading'
  | 'done'
  | 'error'
  | 'cancelled'
  | 'expired';

export interface PresignedUploadFileState {
  /** Stable client-side handle; also the `files[]` index used for 422 mapping. */
  readonly id: string;
  readonly index: number;
  readonly fileName: string;
  readonly fileType: string;
  readonly fileSize: number;
  readonly phase: PresignedUploadPhase;
  /** 0–100. Only meaningful while `uploading`; 100 once `done`. */
  readonly progress: number;
  readonly error?: ApiError;
  /** Present only once `phase === 'done'`. Carries no signed URL. */
  readonly result?: PresignedUploadResult;
}

export interface PresignedUploadAggregate {
  readonly total: number;
  readonly done: number;
  readonly failed: number;
  readonly cancelled: number;
  readonly expired: number;
  readonly inFlight: number;
  /** True once nothing is validating/minting/uploading. */
  readonly settled: boolean;
  /** 0–100, the mean of every file's progress. */
  readonly progress: number;
}

export interface PresignedUploadOptions {
  model: PresignedUploadModel;
  /**
   * Reuse an existing group so several batches land under one UUID. Omitted
   * from the request body when absent; the server mints one
   * (`PresignedUploadService.php:29`).
   */
  uploadGroupUuid?: string;
}

/** Translation keys for the client-side (UX-only) validation failures. */
export const PRESIGNED_UPLOAD_ERROR_KEYS = {
  model: 'uploads.errors.model',
  empty: 'uploads.errors.empty',
  batchSize: 'uploads.errors.batchSize',
  fileName: 'uploads.errors.fileName',
  fileType: 'uploads.errors.fileType',
  fileSize: 'uploads.errors.fileSize',
  expired: 'uploads.errors.expired',
  cancelled: 'uploads.errors.cancelled',
  storage: 'uploads.errors.storage',
} as const;
