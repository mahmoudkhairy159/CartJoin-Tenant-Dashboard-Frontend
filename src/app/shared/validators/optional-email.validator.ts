import { ValidatorFn, Validators } from '@angular/forms';

/**
 * The `nullable, email, max:N` rule every optional email column on this surface
 * declares.
 *
 * `Validators.email` alone rejects a blank control on some Angular versions and
 * — more importantly — a bare `Validators.email` pair repeated per feature is
 * how one of them ends up with the wrong `max`. Declared once and parameterised
 * by the column's length instead.
 */
export function optionalEmailValidators(maxLength: number): ValidatorFn[] {
  return [
    Validators.maxLength(maxLength),
    (control) => {
      const value = String(control.value ?? '').trim();
      return value === '' ? null : (Validators.email(control) ?? null);
    },
  ];
}
