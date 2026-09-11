import { Signal, computed, inject } from '@angular/core';

import { I18nService } from './i18n.service';

/**
 * A `computed()` that also re-evaluates when the translation catalogue changes.
 *
 * Anything built from `i18n.instant()` — table columns, filter definitions,
 * enum label maps — is not otherwise reactive to a runtime language switch,
 * because `instant()` reads the catalogue without registering a dependency.
 * The fix was previously a bare `this.i18n.catalogueVersion();` statement at the
 * top of each computed: easy to omit, and omitting it fails silently as stale
 * labels after switching to `ar` (which §15 requires every screen to survive).
 *
 * ```ts
 * readonly columns = translatedComputed(() => buildAdminColumns(this.i18n));
 * ```
 *
 * Must be called from an injection context (a component field initializer).
 */
export function translatedComputed<T>(compute: () => T): Signal<T> {
  const i18n = inject(I18nService);

  return computed(() => {
    i18n.catalogueVersion();
    return compute();
  });
}
