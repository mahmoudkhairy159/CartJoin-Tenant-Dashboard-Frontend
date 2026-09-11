/**
 * Laravel's `image` rule = `jpg,jpeg,png,gif,bmp,webp` — SVG NOT allowed
 * (StoreBrandRequest/UpdateBrandRequest, same rule as categories). There is
 * no server-side `max:`; the client enforces its own ceiling. Direct multipart
 * upload, NOT the presigned flow.
 */
export const BRAND_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/bmp',
  'image/webp',
] as const;

export const BRAND_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function validateBrandImage(file: File): string | null {
  if (!BRAND_IMAGE_TYPES.includes(file.type as (typeof BRAND_IMAGE_TYPES)[number])) {
    return 'brands.form.imageInvalidType';
  }
  if (file.size > BRAND_IMAGE_MAX_BYTES) {
    return 'brands.form.imageTooLarge';
  }
  return null;
}

export const BRAND_IMAGE_ACCEPT = [...BRAND_IMAGE_TYPES].join(',');
