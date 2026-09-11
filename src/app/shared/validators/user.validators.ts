import { ValidatorFn, Validators } from '@angular/forms';

import { optionalEmailValidators } from './optional-email.validator';
import { optionalTrimmedTextLengthValidator } from './optional-trimmed-text.validator';
import {
  SPREADSHEET_IMPORT_EXTENSIONS,
  SPREADSHEET_IMPORT_MAX_BYTES,
  validateSpreadsheetImportFile,
} from './spreadsheet-import.validator';

/** `UpdateUserRequest` bounds `email` at 255; `StoreUserRequest` text at 256. */
export const USER_TEXT_MAX_LENGTH = 255;
export const USER_NAME_MAX_LENGTH = 256;
/** `StoreUserRequest`: `name` is `required, min:6`. */
export const USER_NAME_MIN_LENGTH_CREATE = 6;
/** `UpdateUserRequest`: `name` is `nullable, min:3, max:255`. */
export const USER_NAME_MIN_LENGTH_UPDATE = 3;
export const USER_USERNAME_MIN_LENGTH = 6;

/**
 * User image rules verified against `StoreUserRequest`/`UpdateUserRequest`:
 * `mimes:jpg,jpeg,png,gif` and `max:10240`. This is the only image on the
 * surface that accepts **gif** and rejects **svg** — the admin avatar and the
 * tenant logo are the mirror image — so the accepted set is declared here and
 * fed to the picker's `accept` attribute rather than inherited from a default.
 *
 * Laravel measures a file `max` in kilobytes, so the ceiling is 10240 KB.
 */
export const USER_AVATAR_MAX_BYTES = 10240 * 1024;
export const USER_AVATAR_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
] as const;
/** File-dialog extension hints matching {@link USER_AVATAR_TYPES}. */
export const USER_AVATAR_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif'] as const;

/**
 * `ImportUsersRequest` declares the same `xlsx`/`xls`/`csv` + `max:10240` pair
 * as every other importable resource, so the rules are aliased rather than
 * re-declared — a copied literal is how the two would silently drift.
 */
export const USER_IMPORT_MAX_BYTES = SPREADSHEET_IMPORT_MAX_BYTES;
export const USER_IMPORT_EXTENSIONS = SPREADSHEET_IMPORT_EXTENSIONS;
export const validateUserImportFile = validateSpreadsheetImportFile;

export function validateUserAvatar(file: File): string | null {
  if (!USER_AVATAR_TYPES.includes(file.type as (typeof USER_AVATAR_TYPES)[number])) {
    return 'users.form.avatarInvalidType';
  }
  if (file.size > USER_AVATAR_MAX_BYTES) {
    return 'users.form.avatarTooLarge';
  }
  return null;
}

/** Backend rule `nullable, email, max:255` — blank is valid, a value must be an email. */
export function optionalUserEmailValidators(): ValidatorFn[] {
  return optionalEmailValidators(USER_TEXT_MAX_LENGTH);
}

/** `StoreUserRequest`: `name` is `required, string, min:6, max:256`. */
export function requiredUserNameValidators(): ValidatorFn[] {
  return [
    Validators.required,
    Validators.minLength(USER_NAME_MIN_LENGTH_CREATE),
    Validators.maxLength(USER_NAME_MAX_LENGTH),
  ];
}

/** `StoreUserRequest`: `username` is `nullable, string, min:6, max:256`. */
export function optionalUserUsernameValidators(): ValidatorFn[] {
  return [optionalTrimmedTextLengthValidator(USER_USERNAME_MIN_LENGTH, USER_NAME_MAX_LENGTH)];
}

/** `UpdateUserRequest`: `name` is `nullable, string, min:3, max:255`. */
export function optionalUserNameValidators(): ValidatorFn[] {
  return [optionalTrimmedTextLengthValidator(USER_NAME_MIN_LENGTH_UPDATE, USER_TEXT_MAX_LENGTH)];
}
