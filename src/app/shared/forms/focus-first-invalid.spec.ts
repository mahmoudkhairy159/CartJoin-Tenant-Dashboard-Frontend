import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup } from '@angular/forms';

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

  /**
   * The defect this was rewritten for. Every translatable form keeps its
   * required fields in per-locale groups, and the branch form keeps its
   * coordinates in `address.location`; reading only the top-level control
   * names resolved the *group*, matched no element, and returned silently. A
   * failed submit then moved nothing and looked like a dead button.
   */
  it('reaches a control nested inside form groups', () => {
    const { host, form } = setup();
    const arabicName = form.get('ar.name');
    arabicName?.setErrors({ required: true });
    arabicName?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-ar-name'));
  });

  /** Two locales render the same control name; the group disambiguates them. */
  it('picks the right locale when both render the same control name', () => {
    const { host, form } = setup();
    const englishName = form.get('en.name');
    englishName?.setErrors({ required: true });
    englishName?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-en-name'));
  });

  it('reaches a control two groups deep', () => {
    const { host, form } = setup();
    const nested = form.get('address.ar.address');
    nested?.setErrors({ required: true });
    nested?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-address-ar'));
  });

  /**
   * A control whose tab has never been opened has no element at all — Material
   * builds a tab body on selection. Moving to it is the tab owner's job; this
   * must not throw on the way past.
   */
  it('survives an invalid control that is not rendered', () => {
    const { host, form } = setup();
    const missing = form.get('hidden.name');
    missing?.setErrors({ required: true });
    missing?.markAsTouched();

    expect(() => focusFirstInvalidControl(form, host)).not.toThrow();
  });

  /**
   * app-location-picker-field's trigger is a `<button>`, which is natively
   * focusable but carries no `tabindex` attribute of its own. The selector
   * must include `button` explicitly or this resolves no focusable element
   * and only the scroll happens — a failed submit then looks like nothing
   * happened at all.
   */
  it('focuses a button-based custom control (e.g. the location picker)', () => {
    const { host, form } = setup();
    const location = form.get('address.location');
    location?.setErrors({ required: true });
    location?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-address-location'));
  });

  it('does nothing when no control is invalid', () => {
    const { host, form } = setup();
    form.markAllAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).not.toBe(host.querySelector('#field-email'));
  });

  it('focuses an invalid field inside a repeater row', () => {
    const { host, form } = setup();
    const quantity = form.get('items.0.quantity');
    quantity?.setErrors({ api: 'Quantity is unavailable.' });
    quantity?.markAsTouched();

    focusFirstInvalidControl(form, host);

    expect(document.activeElement).toBe(host.querySelector('#field-item-quantity'));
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
      en: new FormGroup({ name: new FormControl('') }),
      ar: new FormGroup({ name: new FormControl('') }),
      address: new FormGroup({
        ar: new FormGroup({ address: new FormControl('') }),
        location: new FormControl<{ latitude: number; longitude: number } | null>(null),
      }),
      // Stands in for a locale whose Material tab has never been selected.
      hidden: new FormGroup({ name: new FormControl('') }),
      items: new FormArray([new FormGroup({ quantity: new FormControl(1) })]),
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
          <div formgroupname="en">
            <input id="field-en-name" type="text" formcontrolname="name" />
          </div>
          <div formgroupname="ar">
            <input id="field-ar-name" type="text" formcontrolname="name" />
          </div>
          <div formgroupname="address">
            <div formgroupname="ar">
              <input id="field-address-ar" type="text" formcontrolname="address" />
            </div>
            <div formcontrolname="location">
              <button id="field-address-location" type="button">Pick a location</button>
            </div>
          </div>
          <div formarrayname="items">
            <div formgroupname="0">
              <input id="field-item-quantity" formcontrolname="quantity" />
            </div>
          </div>
        </div>
      `,
    })
    class TestHostComponent {}

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    return { host: fixture.nativeElement as HTMLElement, form };
  }
});
