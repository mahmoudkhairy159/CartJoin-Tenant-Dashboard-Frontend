import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

/**
 * A full-document reload, behind a token so it can be substituted in tests —
 * calling `location.reload()` straight from a service would reload the test
 * runner itself.
 */
export const PAGE_RELOADER = new InjectionToken<() => void>('PAGE_RELOADER', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT);
    return () => document.defaultView?.location.reload();
  },
});
