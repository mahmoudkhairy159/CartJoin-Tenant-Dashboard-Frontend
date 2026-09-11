import { ValidatorFn, Validators } from '@angular/forms';

import { optionalEmailValidators } from './optional-email.validator';
import { phoneE164Validator } from './phone-e164.validator';
import {
  SPREADSHEET_IMPORT_EXTENSIONS,
  SPREADSHEET_IMPORT_MAX_BYTES,
  SpreadsheetImportValidationError,
  validateSpreadsheetImportFile,
} from './spreadsheet-import.validator';

export const TENANT_TEXT_MAX_LENGTH = 255;

/**
 * Laravel's `max:15000` on the tenant logo is measured in kilobytes, so the
 * real ceiling is 15000 KB = 15,360,000 bytes — 3× the admin avatar's
 * 5,120,000. Named so the tenant form cannot silently inherit the avatar
 * limit; this is the single highest-risk copy-paste error in the feature.
 */
export const TENANT_LOGO_MAX_BYTES = 15000 * 1024;
export const TENANT_LOGO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/svg+xml',
] as const;

/** Tenant-admin avatars use the same Laravel `max:15000` image ceiling. */
export const TENANT_ADMIN_AVATAR_MAX_BYTES = TENANT_LOGO_MAX_BYTES;
export const TENANT_ADMIN_AVATAR_TYPES = TENANT_LOGO_TYPES;

export function validateTenantAdminAvatar(file: File): string | null {
  if (!TENANT_ADMIN_AVATAR_TYPES.includes(file.type as (typeof TENANT_ADMIN_AVATAR_TYPES)[number])) {
    return 'tenantAdmins.form.avatarInvalidType';
  }
  if (file.size > TENANT_ADMIN_AVATAR_MAX_BYTES) {
    return 'tenantAdmins.form.avatarTooLarge';
  }
  return null;
}

export const TENANT_IMPORT_MAX_BYTES = SPREADSHEET_IMPORT_MAX_BYTES;
export const TENANT_IMPORT_EXTENSIONS = SPREADSHEET_IMPORT_EXTENSIONS;

export type TenantImportFileValidationError = SpreadsheetImportValidationError;

export function tenantNameValidators(): ValidatorFn[] {
  return [Validators.required, Validators.maxLength(TENANT_TEXT_MAX_LENGTH)];
}

export function tenantCodeValidators(): ValidatorFn[] {
  return [Validators.maxLength(TENANT_TEXT_MAX_LENGTH)];
}

export function tenantPhoneValidators(): ValidatorFn[] {
  return [Validators.required, phoneE164Validator()];
}

/** Backend rule is `nullable, email, max:255` — blank is valid, a value must be an email. */
export function optionalTenantEmailValidators(): ValidatorFn[] {
  return optionalEmailValidators(TENANT_TEXT_MAX_LENGTH);
}

export function validateTenantLogo(file: File): string | null {
  if (!TENANT_LOGO_TYPES.includes(file.type as (typeof TENANT_LOGO_TYPES)[number])) {
    return 'tenants.logo.invalidType';
  }

  if (file.size > TENANT_LOGO_MAX_BYTES) {
    return 'tenants.logo.tooLarge';
  }

  return null;
}

/**
 * `ImportTenantsRequest` and `ImportTenantBranchesRequest` both declare the
 * canonical `xlsx`/`xls`/`csv` + `max:10240` KB pair, so both alias the shared
 * check rather than re-declaring it — a copied literal is how the three would
 * silently drift apart.
 */
export const validateTenantImportFile = validateSpreadsheetImportFile;
export const validateTenantBranchImportFile = validateSpreadsheetImportFile;
