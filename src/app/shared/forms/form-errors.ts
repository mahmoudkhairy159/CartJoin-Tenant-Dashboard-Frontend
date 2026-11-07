import { AbstractControl, FormArray, FormGroup, ValidationErrors } from '@angular/forms';

export type LaravelValidationErrors = Record<string, readonly string[]>;

export interface LaravelErrorMapOptions {
  aliases?: Readonly<Record<string, string>>;
  fallbackMessage?: string;
}

export interface LaravelErrorMapResult {
  mapped: readonly string[];
  unmapped: readonly string[];
}

export interface FieldErrorOptions {
  minlength?: string;
  maxlength?: string;
  min?: string;
  max?: string;
  pattern?: string;
  passwordPolicy?: string;
  e164?: string;
  beforeToday?: string;
  timezone?: string;
  api?: string;
}

const API_ERROR_KEY = 'api';

export function mapLaravelErrorsToForm(
  form: FormGroup,
  errors: LaravelValidationErrors,
  options: LaravelErrorMapOptions = {},
): LaravelErrorMapResult {
  const mapped: string[] = [];
  const unmapped: string[] = [];
  const fallback = options.fallbackMessage ?? 'validation.invalid';

  Object.entries(errors).forEach(([field, messages]) => {
    const controlName = options.aliases?.[field] ?? field;
    const control = form.get(controlName);
    const message = messages[0] ?? fallback;

    if (!control) {
      unmapped.push(...(messages.length ? [...messages] : [fallback]));
      return;
    }

    setControlApiError(control, message);
    mapped.push(message);
  });

  return { mapped, unmapped };
}

export function setControlApiError(control: AbstractControl, message: string): void {
  control.setErrors({ ...(control.errors ?? {}), [API_ERROR_KEY]: message });
  control.markAsTouched();
}

export function clearApiErrors(control: AbstractControl): void {
  if (control instanceof FormGroup || control instanceof FormArray) {
    Object.values(control.controls).forEach((child) => clearApiErrors(child));
    control.updateValueAndValidity({ onlySelf: true, emitEvent: false });
  }

  if (!control.errors || !(API_ERROR_KEY in control.errors)) {
    return;
  }

  const { [API_ERROR_KEY]: _api, ...rest } = control.errors;
  control.setErrors(Object.keys(rest).length ? rest : null);
  control.updateValueAndValidity({ onlySelf: true, emitEvent: false });
}

export function fieldError(
  control: AbstractControl,
  options: FieldErrorOptions = {},
): string | null {
  if (!control.touched && !control.dirty) {
    return null;
  }

  if (control.hasError('required')) {
    return 'validation.required';
  }
  if (control.hasError('email')) {
    return 'validation.email';
  }
  if (control.hasError('minlength')) {
    return options.minlength ?? 'validation.minLength';
  }
  if (control.hasError('maxlength')) {
    return options.maxlength ?? 'validation.maxLength';
  }
  // Numeric bounds — `Validators.min`/`max`, used by coordinate inputs and any
  // other range-checked number. Distinct from minlength/maxlength, which are
  // string lengths.
  if (control.hasError('min')) {
    return options.min ?? 'validation.min';
  }
  if (control.hasError('max')) {
    return options.max ?? 'validation.max';
  }
  if (control.hasError('pattern')) {
    return options.pattern ?? 'validation.pattern';
  }
  if (control.hasError('passwordPolicy')) {
    return options.passwordPolicy ?? 'validation.passwordPolicy';
  }
  if (control.hasError('e164')) {
    return options.e164 ?? 'validation.e164';
  }
  if (control.hasError('beforeToday')) {
    return options.beforeToday ?? 'validation.beforeToday';
  }
  if (control.hasError('timezone')) {
    return options.timezone ?? 'validation.timezone';
  }

  const api = control.getError(API_ERROR_KEY) as ValidationErrors[string] | undefined;
  if (typeof api === 'string') {
    return options.api ?? api;
  }

  return null;
}
