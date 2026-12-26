import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { PasswordFieldComponent } from './password-field.component';

@Component({
  imports: [ReactiveFormsModule, PasswordFieldComponent],
  template: `
    <form [formGroup]="form">
      <app-password-field formControlName="password" label="Password" />
      <app-password-field formControlName="confirmation" label="Confirm password" />
    </form>
  `,
})
class PasswordHostComponent {
  readonly form = new FormGroup({
    password: new FormControl(''),
    confirmation: new FormControl(''),
  });
}

describe('PasswordFieldComponent in a reactive form', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PasswordHostComponent],
      providers: [provideTranslateStub()],
    });
  });

  it('forwards input and blur once without registering either inner input on the form', async () => {
    const warn = vi.spyOn(console, 'warn');
    try {
      const fixture = TestBed.createComponent(PasswordHostComponent);
      await fixture.whenStable();
      const form = fixture.componentInstance.form;
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
      const changed = vi.fn();
      form.valueChanges.subscribe(changed);

      input.value = 'test value';
      input.dispatchEvent(new Event('input'));
      expect(changed).toHaveBeenCalledTimes(1);
      expect(form.value).toEqual({ password: 'test value', confirmation: '' });
      expect(form.touched).toBe(false);
      input.dispatchEvent(new Event('blur'));
      expect(form.controls.password.touched).toBe(true);
      expect(form.controls.confirmation.touched).toBe(false);
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('NG01354'));
    } finally {
      warn.mockRestore();
    }
  });

  it('reflects parent writes, disabled state and reset on the inner input', async () => {
    const fixture = TestBed.createComponent(PasswordHostComponent);
    await fixture.whenStable();
    const control = fixture.componentInstance.form.controls.password;
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');

    control.setValue('test value');
    control.disable();
    await fixture.whenStable();
    expect(input.value).toBe('test value');
    expect(input.disabled).toBe(true);

    control.enable();
    control.reset();
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(input.disabled).toBe(false);
  });
});
