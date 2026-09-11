// Wire values are enum NAME strings, so the int-backed generated AdminExportJobStatus cannot parse them.
export type ExportJobStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

export const TERMINAL_EXPORT_STATUSES = ['COMPLETED', 'FAILED', 'EXPIRED'] as const;

/**
 * UI phase for async export/import jobs. `expired` means the job should offer re-run recovery:
 * either the backend explicitly returned status `EXPIRED`, or status polling ended with a terminal
 * error that the backend does not classify with a machine-readable code.
 */
export type ExportJobPhase =
  | 'idle'
  | 'starting'
  | 'polling'
  | 'ready'
  | 'failed'
  | 'expired'
  | 'timeout';

export type ImportPreviewStats = Record<string, unknown>;

export interface ExportJobDispatch {
  job_id: string;
  status: ExportJobStatus;
  estimated_count: number;
}

export interface ExportJobStatusResponse {
  job_id: string;
  status: ExportJobStatus;
  requested_at: string;
  completed_at: string | null;
  expires_at?: string;
  row_count?: number;
  preview?: ImportPreviewStats;
  error?: string;
}

export interface ImportDispatch {
  job_id: string;
  file_name: string;
  file_size: string;
}

export interface ImportPreviewDispatch {
  job_id: string;
  status: ExportJobStatus;
  file_name: string;
  file_size: string;
}
