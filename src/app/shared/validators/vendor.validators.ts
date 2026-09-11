import { ValidatorFn, Validators } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';
import { validateSpreadsheetImportFile } from './spreadsheet-import.validator';

export const VENDOR_TEXT_MAX_LENGTH = 255;
/**
 * `max:15000` in `StoreVendorRequest`, and Laravel's `max` on a file counts
 * kibibytes — 15,360,000 bytes, 3x the Admins avatar limit (vendors.md
 * Payload table). Never reuse the avatar validator's max here.
 */
export const VENDOR_LOGO_MAX_BYTES = 15000 * 1024;
export const VENDOR_LOGO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/svg+xml',
  'image/webp',
] as const;

export function vendorNameValidators(): ValidatorFn[] {
  return [Validators.required, Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function vendorSlugValidators(): ValidatorFn[] {
  return [Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function vendorPhoneValidators(): ValidatorFn[] {
  return [phoneE164Validator(), Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function vendorWebsiteValidators(): ValidatorFn[] {
  return [Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function vendorEmailValidators(): ValidatorFn[] {
  return [Validators.required, Validators.email, Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function validateVendorLogo(file: File): string | null {
  if (!VENDOR_LOGO_TYPES.includes(file.type as (typeof VENDOR_LOGO_TYPES)[number])) {
    return 'vendors.logo.invalidType';
  }
  if (file.size > VENDOR_LOGO_MAX_BYTES) {
    return 'vendors.logo.tooLarge';
  }
  return null;
}

export const validateVendorImportFile = validateSpreadsheetImportFile;
