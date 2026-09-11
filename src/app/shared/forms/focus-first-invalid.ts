import { FormGroup } from '@angular/forms';

/**
 * Moves focus to the control of the first invalid form field inside `root`.
 *
 * Angular renders `formControlName` as the lowercase `formcontrolname`
 * attribute, so both plain inputs and custom value-accessor hosts
 * (`<app-password-field formControlName="…">`) are found; for a custom host
 * the focusable input inside it is used.
 */
export function focusFirstInvalidControl(form: FormGroup, root: HTMLElement): void {
  const firstName = Object.keys(form.controls).find((name) => {
    const control = form.get(name);
    return control !== null && control.invalid && (control.touched || control.dirty);
  });
  if (firstName === undefined) {
    return;
  }

  const host = root.querySelector(`[formcontrolname="${firstName}"]`);
  if (host === null) {
    return;
  }

  const focusable = (
    host instanceof HTMLElement && host.matches('input, select, textarea')
      ? host
      : host.querySelector('input, select, textarea')
  ) as HTMLElement | null;
  focusable?.focus();
}
