import {
  ExportJobDispatch,
  ExportJobStatus,
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';

/**
 * Parsers for the async export/import envelopes. Nothing here is
 * resource-specific: the six async-export resources (Admins, Users, Tenants,
 * Tenant Branches, Tenant Admins, Vendors) return the same shapes, so this
 * lives in `core/api` rather than being copied into each feature service.
 *
 * Status is the enum NAME string, not an int — see CLAUDE.md C4.
 */

export function parseExportJobDispatch(value: unknown): ExportJobDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'export job dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    estimated_count: requireNumber(record['estimated_count'], 'estimated_count'),
  };
}

export function parseImportDispatch(value: unknown): ImportDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'import dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    file_name: requireString(record['file_name'], 'file_name'),
    file_size: requireString(record['file_size'], 'file_size'),
  };
}

export function parseImportPreviewDispatch(value: unknown): ImportPreviewDispatch | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'import preview dispatch');
  return {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    file_name: requireString(record['file_name'], 'file_name'),
    file_size: requireString(record['file_size'], 'file_size'),
  };
}

export function parseExportJobStatusResponse(value: unknown): ExportJobStatusResponse | undefined {
  if (value === undefined) {
    return undefined;
  }

  const record = requireRecord(value, 'export job status');
  const response: ExportJobStatusResponse = {
    job_id: requireString(record['job_id'], 'job_id'),
    status: parseExportJobStatus(record['status']),
    requested_at: requireString(record['requested_at'], 'requested_at'),
    completed_at: readNullableString(record['completed_at'], 'completed_at'),
  };

  if (typeof record['expires_at'] === 'string') {
    response.expires_at = record['expires_at'];
  }

  if (typeof record['row_count'] === 'number') {
    response.row_count = record['row_count'];
  }

  if (isRecord(record['preview'])) {
    response.preview = record['preview'];
  }

  if (typeof record['error'] === 'string') {
    response.error = record['error'];
  }

  return response;
}

export function parseExportJobStatus(value: unknown): ExportJobStatus {
  if (
    value === 'QUEUED' ||
    value === 'PROCESSING' ||
    value === 'COMPLETED' ||
    value === 'FAILED' ||
    value === 'EXPIRED'
  ) {
    return value;
  }

  throw new Error(`Invalid export job status: ${String(value)}`);
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Invalid ${label} payload`);
  }

  return value;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid export job ${field}`);
  }

  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Invalid export job ${field}`);
  }

  return value;
}

function readNullableString(value: unknown, field: string): string | null {
  if (value === null || typeof value === 'string') {
    return value;
  }

  throw new Error(`Invalid export job ${field}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
