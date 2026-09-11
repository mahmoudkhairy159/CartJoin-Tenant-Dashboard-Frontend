/**
 * Client-side preflight for the two category uploads.
 *
 * The backend rule is `['nullable', 'image']` with **no `max:`** — the only
 * server ceiling is PHP's `upload_max_filesize`, which surfaces as a 413 or a
 * truncated request rather than a mappable 422. The client therefore enforces
 * its own ceiling.
 *
 * Laravel 12's `image` rule = `jpg,jpeg,png,gif,bmp,webp` — **SVG is NOT
 * allowed** (ironic for `icon`, but the rule is identical for both fields).
 * This is direct multipart upload, NOT the presigned flow — the 5 MB / 10-file
 * presigned limits do not apply.
 */

/** Laravel `image` rule mime whitelist (SVG excluded). */
export const CATEGORY_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/bmp',
  'image/webp',
] as const;

/**
 * Chosen client-side ceiling (5 MB) — the backend declares none. Generous
 * enough for any sensible category image/icon, small enough to fail fast
 * before a request the server would truncate.
 */
export const CATEGORY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function validateCategoryImage(file: File): string | null {
  if (!CATEGORY_IMAGE_TYPES.includes(file.type as (typeof CATEGORY_IMAGE_TYPES)[number])) {
    return 'categories.form.imageInvalidType';
  }
  if (file.size > CATEGORY_IMAGE_MAX_BYTES) {
    return 'categories.form.imageTooLarge';
  }
  return null;
}

export const CATEGORY_IMAGE_ACCEPT = [...CATEGORY_IMAGE_TYPES].join(',');
