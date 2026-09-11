/**
 * Laravel rule: `['nullable', 'image']` on both fields — the 6-mime
 * whitelist (SVG rejected), no `max:`; 5 MB client ceiling. Direct multipart,
 * not presigned.
 */
export const BANNER_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/bmp',
  'image/webp',
] as const;

export const BANNER_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function validateBannerImage(file: File): string | null {
  if (!BANNER_IMAGE_TYPES.includes(file.type as (typeof BANNER_IMAGE_TYPES)[number])) {
    return 'banners.form.imageInvalidType';
  }
  if (file.size > BANNER_IMAGE_MAX_BYTES) {
    return 'banners.form.imageTooLarge';
  }
  return null;
}

export const BANNER_IMAGE_ACCEPT = [...BANNER_IMAGE_TYPES].join(',');
