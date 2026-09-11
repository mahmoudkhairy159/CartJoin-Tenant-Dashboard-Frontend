import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';

import { focusFirstInvalidControl } from './focus-first-invalid';

describe('focusFirstInvalidControl', () => {
  it('focuses the input of the first touched invalid control', () => {
    const { host, form } = setup();
    const email = form.get('email');
    email?.setErrors({ bad: true });
    email?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-email'));
  });

  it('descends into custom value-accessor hosts to focus their inner input', () => {
    const { host, form } = setup();
    const password = form.get('password');
    password?.setErrors({ required: true });
    password?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-password'));
  });

  it('does nothing when no control is invalid', () => {
    const { host, form } = setup();
    form.markAllAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).not.toBe(host.querySelector('#field-email'));
  });

  /**
   * The helper reads the lowercase `formcontrolname` attribute Angular renders
   * plus the FormGroup instance — no real form directives are required to
   * exercise it, so the host renders plain attributes.
   */
  function setup(): { host: HTMLElement; form: FormGroup } {
    const form = new FormGroup({
      email: new FormControl(''),
      password: new FormControl(''),
    });

    @Component({
      standalone: true,
      selector: 'app-test-host',
      template: `
        <div>
          <input id="field-email" type="text" formcontrolname="email" />
          <span formcontrolname="password">
            <input id="field-password" type="text" />
          </span>
        </div>
      `,
    })
    class TestHostComponent {}

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    return { host: fixture.nativeElement as HTMLElement, form };
  }
});
