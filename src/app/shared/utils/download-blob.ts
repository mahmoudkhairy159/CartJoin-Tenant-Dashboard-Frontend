/**
 * Saves a blob to the user's downloads as `filename`.
 *
 * Promoted from `export-button`'s private `saveBlob` once loyalty needed the
 * same recipe: its export answers shapes the shared export button cannot
 * consume, so it drives its own download and would otherwise have copied this.
 *
 * The object URL is revoked immediately: the download is bound to it at click
 * time, and a leaked URL pins the whole file in memory for the page's
 * lifetime.
 */
export function downloadBlob(blob: Blob, filename: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const anchor = doc.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
