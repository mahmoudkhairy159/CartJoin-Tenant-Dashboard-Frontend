import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { isValidTimezone } from '@shared/utils/timezone.util';

/** Client-side mirror of Laravel's `timezone` validation rule. */
export function timezoneValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (value == null || value === '') {
      return null;
    }

    return isValidTimezone(String(value)) ? null : { timezone: true };
  };
}
