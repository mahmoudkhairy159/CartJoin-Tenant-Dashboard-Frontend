import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export interface DateRangeValidatorOptions {
  allowEqual?: boolean;
}

/** Validates two optional local date-time controls on the same form group. */
export function dateRangeValidator(
  startsAtControl: string,
  endsAtControl: string,
  options: DateRangeValidatorOptions = {},
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const startsAt = dateValue(group.get(startsAtControl)?.value);
    const endsAt = dateValue(group.get(endsAtControl)?.value);

    if (startsAt === null || endsAt === null) {
      return null;
    }

    const ordered = options.allowEqual ? endsAt >= startsAt : endsAt > startsAt;
    return ordered ? null : { dateRange: true };
  };
}

function dateValue(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}
