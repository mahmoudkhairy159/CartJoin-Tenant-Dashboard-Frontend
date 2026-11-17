import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const E164_PATTERN = /^\+?\d{10,14}$/;

export function phoneE164Validator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '');
    return value === '' || E164_PATTERN.test(value) ? null : { e164: true };
  };
}
