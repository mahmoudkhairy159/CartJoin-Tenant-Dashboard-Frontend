import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Base used only to parse relative paths; never requested. */
const PARSE_BASE = 'https://cms-preview.invalid';

export interface CmsUrlOptions {
  /** Absolute URLs must use `https:`. Relative paths still inherit the storefront's origin. */
  httpsOnly?: boolean;
}

/**
 * The CMS link rule, mirroring the storefront's `cmsHttpUrl` and the backend's
 * `CmsContent::url()`: a relative path starting with a single `/`, or an
 * absolute `http(s)://` URL with a host. No whitespace, no backslashes, no
 * embedded credentials. Anything else (`javascript:`, `data:`, `//host`,
 * `/\host`) is rejected, because the storefront drops it at render time and
 * the link would silently vanish.
 *
 * Returns the trimmed URL when it passes, otherwise `null`.
 */
export function cmsSafeUrl(value: string | null | undefined, options: CmsUrlOptions = {}): string | null {
  const candidate = String(value ?? '').trim();
  if (!candidate || !/^(?:\/(?![/\\])|https?:\/\/[^\s/])/iu.test(candidate) || /[\s\\]/u.test(candidate)) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(candidate, PARSE_BASE);
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return null;
  }
  if (options.httpsOnly && !candidate.startsWith('/') && url.protocol !== 'https:') {
    return null;
  }
  return candidate;
}

/**
 * Form validator for {@link cmsSafeUrl}. Empty is valid because the fields
 * are optional; pair with `Validators.required` where a URL is mandatory.
 */
export function cmsUrlValidator(options: CmsUrlOptions = {}): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    return value === '' || cmsSafeUrl(value, options) !== null ? null : { cmsUrl: true };
  };
}
