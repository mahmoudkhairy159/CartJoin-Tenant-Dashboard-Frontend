import { HttpContext } from '@angular/common/http';

import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';

export interface FormWriteOptions {
  context: HttpContext;
}

/**
 * Request options for a create/update issued from a reactive form.
 *
 * A form renders its own failure (a 403 becomes an inline message next to the
 * save button), so the interceptor's global forbidden toast is suppressed —
 * otherwise the operator sees the error twice. Hard rule 4 still holds: a 403
 * is a permission error, never a session error, and never logs anyone out.
 *
 * Every form page needs exactly this, so it lives here rather than having each
 * one construct an `HttpContext` and import HTTP plumbing into a component.
 */
export function formWriteOptions(): FormWriteOptions {
  return { context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true) };
}
