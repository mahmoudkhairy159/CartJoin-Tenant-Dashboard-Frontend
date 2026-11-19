import { FormControl } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';

describe('phoneE164Validator', () => {
  const validator = phoneE164Validator();

  it('accepts 10 to 14 digits with an optional leading plus', () => {
    expect(validator(new FormControl('+201001001001'))).toBeNull();
    expect(validator(new FormControl('01001001001'))).toBeNull();
  });

  it('rejects other shapes', () => {
    expect(validator(new FormControl('0100-1001001'))).toEqual({ e164: true });
    expect(validator(new FormControl('+123456789012345'))).toEqual({ e164: true });
  });
});
