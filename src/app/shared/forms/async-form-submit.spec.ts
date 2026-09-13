import { signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { Cooldown } from '@shared/utils/cooldown';
import { createAsyncFormSubmit } from './async-form-submit';

describe('createAsyncFormSubmit', () => {
  it('starts busy work only for valid, non-cooling forms and clears previous api errors', () => {
    const form = new FormGroup({
      email: new FormControl('', { nonNullable: true, validators: Validators.required }),
    });
    form.controls.email.setErrors({ api: 'Old API error.' });

    const state = createAsyncFormSubmit(fakeCooldown());
    expect(state.begin(form)).toBe(false);
    expect(form.controls.email.getError('api')).toBeUndefined();
    expect(form.controls.email.touched).toBe(true);

    form.controls.email.setValue('admin@example.com');
    expect(state.begin(form)).toBe(true);
    expect(state.busy()).toBe(true);
  });

  it('maps 422 responses and keeps unmapped validation as a summary', () => {
    const form = new FormGroup({
      email: new FormControl('', { nonNullable: true }),
    });
    const state = createAsyncFormSubmit(fakeCooldown());
    state.begin(form);

    const result = state.fail(
      {
        statusCode: 422,
        message: 'Invalid.',
        errors: {
          email: ['Already taken.'],
          other: ['Something else failed.'],
        },
      },
      { form },
    );

    expect(state.busy()).toBe(false);
    expect(form.controls.email.getError('api')).toBe('Already taken.');
    expect(result.unmappedErrors).toEqual(['Something else failed.']);
    expect(state.formError()).toBe('Something else failed.');
  });

  it('substitutes neutral copy for unmapped 422 keys when a validationSummary is given', () => {
    const form = new FormGroup({
      code: new FormControl('', { nonNullable: true }),
    });
    const state = createAsyncFormSubmit(fakeCooldown());

    // `resend-otp-code` validates `exists:admins,email`; echoing that message
    // back would confirm whether the account exists.
    state.fail(
      {
        statusCode: 422,
        message: 'Invalid.',
        errors: { email: ['The selected email is invalid.'] },
      },
      { form, validationSummary: 'auth.recovery.verify.invalid' },
    );

    expect(state.formError()).toBe('auth.recovery.verify.invalid');
  });

  it('uses Retry-After for throttled responses and separates offline from server errors', () => {
    const cooldown = fakeCooldown();
    const state = createAsyncFormSubmit(cooldown);

    state.fail(
      { statusCode: 429, message: 'Too many.', retryAfter: 17 },
      {
        throttledMessage: 'auth.recovery.throttled',
      },
    );
    expect(cooldown.start).toHaveBeenCalledWith(17);
    expect(state.formError()).toBe('auth.recovery.throttled');

    state.fail({ statusCode: 0, message: 'No response.' });
    expect(state.formError()).toBe('errors.offline');

    state.fail({ statusCode: 503, message: 'Down.' });
    expect(state.formError()).toBe('errors.server');
  });

  it('starts the cooldown on demand and blocks the next request until it ends', () => {
    const cooldown = fakeCooldown();
    const state = createAsyncFormSubmit(cooldown);

    state.startCooldown(60);

    expect(cooldown.start).toHaveBeenCalledWith(60);
    expect(state.cooldownRemaining()).toBe(60);
    expect(state.beginRequest()).toBe(false);

    cooldown.stop();
    expect(state.beginRequest()).toBe(true);
  });
});

function fakeCooldown(): Cooldown {
  const remaining = signal(0);
  return {
    remaining: remaining.asReadonly(),
    start: vi.fn((seconds: number) => remaining.set(seconds)),
    stop: vi.fn(() => remaining.set(0)),
  };
}
