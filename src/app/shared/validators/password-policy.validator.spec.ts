import { FormControl } from '@angular/forms';

import { evaluatePasswordPolicy, passwordPolicyValidator } from './password-policy.validator';

describe('password policy validator', () => {
  it('returns each rule result', () => {
    const result = evaluatePasswordPolicy('weak', 'different');

    expect(result.minLength).toBe(false);
    expect(result.lowercase).toBe(true);
    expect(result.uppercase).toBe(false);
    expect(result.digit).toBe(false);
    expect(result.symbol).toBe(false);
    expect(result.matchesConfirmation).toBe(false);
    expect(result.valid).toBe(false);
  });

  it('accepts compliant values', () => {
    const control = new FormControl('Strong1!');

    expect(passwordPolicyValidator()(control)).toBeNull();
  });
});
