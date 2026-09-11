import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * The `nullable, string, min:X, max:Y` rule shape — blank is valid, a value is
 * bounded.
 *
 * Trims before measuring so a field of spaces reads as blank rather than as a
 * too-short value, and reports Angular's own `minlength`/`maxlength` error
 * shapes so `fieldError()` renders the standard messages.
 */
export function optionalTrimmedTextLengthValidator(
  minLength: number,
  maxLength: number,
): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const rawValue = control.value;
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';

    if (!value) {
      return null;
    }

    if (value.length < minLength) {
      return { minlength: { requiredLength: minLength, actualLength: value.length } };
    }

    if (value.length > maxLength) {
      return { maxlength: { requiredLength: maxLength, actualLength: value.length } };
    }

    return null;
  };
}
