import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

import { optionalTrimmedTextLengthValidator } from './optional-trimmed-text.validator';
import { phoneE164Validator } from './phone-e164.validator';
import { passwordPolicyValidator } from './password-policy.validator';
import {
  SPREADSHEET_IMPORT_EXTENSIONS,
  SPREADSHEET_IMPORT_MAX_BYTES,
  SpreadsheetImportValidationError,
  validateSpreadsheetImportFile,
} from './spreadsheet-import.validator';

export const ADMIN_NAME_MIN_LENGTH = 6;
export const ADMIN_TEXT_MAX_LENGTH = 256;
export const ADMIN_PASSWORD_MIN_LENGTH = 8;
export const ADMIN_PASSWORD_MAX_LENGTH = 256;
/**
 * Laravel's `max:5000` on `image` is measured in kilobytes, not megabytes, so
 * the real ceiling is 5000 KB — slightly under a true 5 MiB. Using 5 MiB here
 * would let a file through the client only for the server to reject it at 422.
 */
export const ADMIN_AVATAR_MAX_BYTES = 5000 * 1024;
export const ADMIN_AVATAR_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/svg+xml',
] as const;
export const ADMIN_IMPORT_MAX_BYTES = SPREADSHEET_IMPORT_MAX_BYTES;
export const ADMIN_IMPORT_EXTENSIONS = SPREADSHEET_IMPORT_EXTENSIONS;

export type AdminImportFileValidationError = SpreadsheetImportValidationError;

/**
 * Backend only requires `alpha_num`; the UI keeps the existing OTP-sized
 * bounds so accidental pasted paragraphs are caught before submission.
 */
export const RECOVERY_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;

export function loginIdentityValidators() {
  return [Validators.required];
}

export function loginPasswordValidators() {
  return [Validators.required];
}

export function recoveryEmailValidators() {
  return [Validators.required, Validators.pattern(/^(?:[^\s@]+@[^\s@]+\.[^\s@]+|\+?[\d\s()-]{10,22})$/)];
}

export function recoveryCodeValidators() {
  return [Validators.required, Validators.pattern(RECOVERY_CODE_PATTERN)];
}

export function adminPasswordValidators(confirmationControlName?: string) {
  return [
    Validators.required,
    Validators.maxLength(ADMIN_PASSWORD_MAX_LENGTH),
    passwordPolicyValidator(confirmationControlName),
  ];
}

export function adminPasswordConfirmationValidators() {
  return [Validators.required, Validators.maxLength(ADMIN_PASSWORD_MAX_LENGTH)];
}

export function currentAdminPasswordValidators() {
  return [Validators.required];
}

export function adminNameValidators() {
  return [
    Validators.required,
    Validators.minLength(ADMIN_NAME_MIN_LENGTH),
    Validators.maxLength(ADMIN_TEXT_MAX_LENGTH),
  ];
}

export function adminUsernameValidators() {
  return adminNameValidators();
}

export function optionalAdminUsernameValidators(): ValidatorFn[] {
  return [optionalTrimmedTextLengthValidator(ADMIN_NAME_MIN_LENGTH, ADMIN_TEXT_MAX_LENGTH)];
}

export function adminEmailValidators() {
  return [Validators.email];
}

export function adminPhoneValidators() {
  return [Validators.required, phoneE164Validator()];
}

export function optionalAdminBirthDateValidators() {
  return [beforeTodayValidator];
}

/**
 * Mirrors the backend rule `nullable, date, before:today`. A blank value is valid — required-ness
 * is the caller's job — but a supplied date must be strictly before today, matching the 422 the
 * server would otherwise return on `birth_date`.
 */
function beforeTodayValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string | null;
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { beforeToday: true };
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  return parsed.getTime() < todayStart.getTime() ? null : { beforeToday: true };
}

export function fcmTokenValidators() {
  return [Validators.required];
}

export function validateAdminAvatar(file: File): string | null {
  if (!ADMIN_AVATAR_TYPES.includes(file.type as (typeof ADMIN_AVATAR_TYPES)[number])) {
    return 'profile.avatar.invalidType';
  }

  if (file.size > ADMIN_AVATAR_MAX_BYTES) {
    return 'profile.avatar.tooLarge';
  }

  return null;
}

/**
 * `ImportAdminsRequest` declares the canonical `xlsx`/`xls`/`csv` +
 * `max:10240` KB pair, so it aliases the shared check rather than
 * re-declaring it — a copied literal is how the copies would silently drift.
 */
export const validateAdminImportFile = validateSpreadsheetImportFile;
