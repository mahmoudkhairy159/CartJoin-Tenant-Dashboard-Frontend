// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**) at commit 257f5b5d. Regenerate with:
//   bun run gen:types
// ---------------------------------------------------------------------------
// Source: Modules/Core/App/Enums/QueueOperationStatus.php  (backed by int)

export const QueueOperationStatus = {
  QUEUED: 1,
  RUNNING: 2,
  RETRYING: 3,
  HANDLED: 4,
  FAILED: 5,
} as const;

export type QueueOperationStatus = (typeof QueueOperationStatus)[keyof typeof QueueOperationStatus];

export const QueueOperationStatusValues: readonly QueueOperationStatus[] = Object.values(QueueOperationStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const QueueOperationStatusLabels: Record<QueueOperationStatus, string> = {
  [QueueOperationStatus.QUEUED]: 'Queued',
  [QueueOperationStatus.RUNNING]: 'Running',
  [QueueOperationStatus.RETRYING]: 'Retrying',
  [QueueOperationStatus.HANDLED]: 'Handled',
  [QueueOperationStatus.FAILED]: 'Failed',
};

export function isQueueOperationStatus(value: unknown): value is QueueOperationStatus {
  return (QueueOperationStatusValues as readonly unknown[]).includes(value);
}
