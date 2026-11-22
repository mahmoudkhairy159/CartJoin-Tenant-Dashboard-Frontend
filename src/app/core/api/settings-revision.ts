import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { auditTime, filter, fromEvent, merge } from 'rxjs';

export const SETTINGS_REVISION = 'X-Settings-Revision';

export function settingsWriteOptions(revision: string | null, context?: HttpContext) {
  return { context, headers: revision ? { [SETTINGS_REVISION]: revision } : undefined };
}

export function refreshSettingsOnFocus(canRefresh: () => boolean, reload: () => void): void {
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  if (!document.defaultView) return;

  merge(fromEvent(document.defaultView, 'focus'), fromEvent(document, 'visibilitychange')).pipe(
    auditTime(100),
    filter(() => document.visibilityState === 'visible' && canRefresh()),
    takeUntilDestroyed(destroyRef),
  ).subscribe(() => reload());
}
