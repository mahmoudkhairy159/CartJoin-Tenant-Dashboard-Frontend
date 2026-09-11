import { FormControl } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';

describe('phoneE164Validator', () => {
  const validator = phoneE164Validator();

  it('accepts + followed by 10 to 15 digits', () => {
    expect(validator(new FormControl('+201001001001'))).toBeNull();
  });

  it('rejects other shapes', () => {
    expect(validator(new FormControl('01001001001'))).toEqual({ e164: true });
  });
});
