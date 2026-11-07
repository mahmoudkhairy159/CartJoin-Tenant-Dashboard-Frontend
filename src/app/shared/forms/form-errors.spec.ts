import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';

import {
  clearApiErrors,
  fieldError,
  mapLaravelErrorsToForm,
  setControlApiError,
} from './form-errors';

describe('form error helpers', () => {
  it('maps Laravel field errors onto matching controls and returns unmapped summaries', () => {
    const form = new FormGroup({
      email: new FormControl('', { nonNullable: true }),
    });

    const result = mapLaravelErrorsToForm(form, {
      email: ['Already taken.'],
      profile: ['Cannot update this account.'],
    });

    expect(form.controls.email.getError('api')).toBe('Already taken.');
    expect(form.controls.email.touched).toBe(true);
    expect(result.mapped).toEqual(['Already taken.']);
    expect(result.unmapped).toEqual(['Cannot update this account.']);
  });

  it('supports backend-to-form field aliases', () => {
    const form = new FormGroup({
      current: new FormControl('', { nonNullable: true }),
    });

    mapLaravelErrorsToForm(
      form,
      { old_password: ['Wrong password.'] },
      {
        aliases: { old_password: 'current' },
      },
    );

    expect(form.controls.current.getError('api')).toBe('Wrong password.');
  });

  it('clears only api errors before the next submit', () => {
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    control.updateValueAndValidity();
    setControlApiError(control, 'Server says no.');

    clearApiErrors(control);

    expect(control.getError('api')).toBeUndefined();
    expect(control.hasError('required')).toBe(true);
  });

  it('resolves standard field error translation keys before api messages', () => {
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    control.markAsTouched();
    setControlApiError(control, 'Server says no.');

    expect(fieldError(control)).toBe('validation.required');
  });

  it('clears dotted server errors in repeater rows while keeping local validation', () => {
    const quantity = new FormControl(0, Validators.min(1));
    const form = new FormGroup({
      items: new FormArray([new FormGroup({ quantity })]),
    });
    mapLaravelErrorsToForm(form, { 'items.0.quantity': ['Quantity is unavailable.'] });

    clearApiErrors(form);

    expect(quantity.hasError('api')).toBe(false);
    expect(quantity.hasError('min')).toBe(true);
    quantity.setValue(1);
    expect(form.valid).toBe(true);
  });
});
