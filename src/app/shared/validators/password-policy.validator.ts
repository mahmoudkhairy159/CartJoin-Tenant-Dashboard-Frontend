import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export interface PasswordPolicyResult {
  minLength: boolean;
  maxLength: boolean;
  lowercase: boolean;
  uppercase: boolean;
  digit: boolean;
  symbol: boolean;
  matchesConfirmation: boolean;
  valid: boolean;
}

export function evaluatePasswordPolicy(
  password: string,
  confirmation = password,
): PasswordPolicyResult {
  const result = {
    minLength: password.length >= 8,
    maxLength: password.length <= 256,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    matchesConfirmation: password === confirmation,
  };

  return {
    ...result,
    valid: Object.values(result).every(Boolean),
  };
}

export function passwordPolicyValidator(confirmationControlName?: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const password = String(control.value ?? '');
    const confirmation =
      confirmationControlName && control.parent
        ? String(control.parent.get(confirmationControlName)?.value ?? '')
        : password;
    const policy = evaluatePasswordPolicy(password, confirmation);

    return policy.valid ? null : { passwordPolicy: policy };
  };
}
