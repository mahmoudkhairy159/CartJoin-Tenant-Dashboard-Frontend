import { FormArray, FormGroup } from '@angular/forms';

/**
 * Moves focus to the first invalid field inside `root`, and scrolls it into
 * view.
 *
 * **Nested paths are the point.** The earlier version read only
 * `Object.keys(form.controls)` and matched `[formcontrolname="<name>"]`, so a
 * form whose invalid control sat in a group — `ar.name`, `address.location`,
 * `address.ar.address`, every translatable form in the application — resolved
 * the group itself, found no element bound to that name, and returned having
 * done nothing. A failed submit then left the page exactly as it was, with the
 * offending field below the fold or behind an unselected tab.
 *
 * Angular renders `formGroupName` and `formControlName` as the lowercase
 * `formgroupname` / `formcontrolname` attributes, so a path maps directly onto
 * a descendant selector: `address.ar.address` becomes
 * `[formgroupname="address"] [formgroupname="ar"] [formcontrolname="address"]`.
 * That also disambiguates the two `name` controls a translatable form renders,
 * one per locale.
 *
 * A control inside a Material tab that is not selected has no element at all —
 * the tab body is created on selection — so nothing is found and nothing is
 * focused. Switching to it is the tab owner's job: `app-translatable-input`
 * moves to its first invalid locale, and this runs on what is then on screen.
 */
export function focusFirstInvalidControl(form: FormGroup, root: HTMLElement): void {
  const path = firstInvalidPath(form);
  if (path === null) {
    return;
  }

  const host = root.querySelector(selectorForPath(path));
  if (host === null) {
    return;
  }

  // `button` matters as much as the native form controls: custom
  // ControlValueAccessors such as app-location-picker-field render a
  // `<button>` trigger with no `tabindex` of its own (buttons are natively
  // focusable), so omitting it here left the page scrolling to the field
  // without ever moving focus into it — a failed submit looked like nothing
  // had happened at all.
  const focusableSelector =
    'input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"]):not([aria-disabled="true"])';
  const focusable = (
    host instanceof HTMLElement && host.matches(focusableSelector)
      ? host
      : host.querySelector(focusableSelector)
  ) as HTMLElement | null;

  // Scroll the *field* rather than the input, so its label and error message
  // come with it; `block: 'center'` keeps it clear of the sticky header.
  // Feature-detected because the test environment implements no scrolling, and
  // a missing scroll must not cost the focus move that follows it.
  const field = (focusable ?? host).closest('mat-form-field, .tagus-form-group') ?? host;
  if (typeof field.scrollIntoView === 'function') {
    field.scrollIntoView({ block: 'center' });
  }
  focusable?.focus({ preventScroll: true });
}

/**
 * The dotted path of the first invalid leaf control, depth-first — which is
 * declaration order, and close enough to reading order for the field it lands
 * on to be the one a reader would reach first.
 *
 * Only a control the user has touched or changed counts, matching what the
 * fields themselves render: a pristine form that has never been submitted
 * shows no errors, so there is nothing to move to.
 */
export function firstInvalidPath(group: FormGroup | FormArray, prefix = ''): string | null {
  const controls: Record<string, unknown> = group.controls as Record<string, unknown>;

  for (const name of Object.keys(controls)) {
    const control = group.get(name);
    if (control === null || control.valid || control.disabled) {
      continue;
    }

    const path = prefix === '' ? name : `${prefix}.${name}`;

    if (control instanceof FormGroup || control instanceof FormArray) {
      const nested = firstInvalidPath(control, path);
      if (nested !== null) {
        return nested;
      }
      continue;
    }

    if (control.touched || control.dirty) {
      return path;
    }
  }

  return null;
}

/** Intermediate segments can be named groups or nested arrays. */
function selectorForPath(path: string): string {
  const segments = path.split('.');
  const leaf = segments.pop() as string;

  return [
    ...segments.map(
      (segment) => `:is([formgroupname="${cssEscape(segment)}"], [formarrayname="${cssEscape(segment)}"])`,
    ),
    `[formcontrolname="${cssEscape(leaf)}"]`,
  ].join(' ');
}

/**
 * A `FormArray` index is a valid control name but not a valid CSS identifier
 * inside an unquoted attribute value; quoting handles it, and escaping the
 * quote characters keeps a hostile name from breaking out of the selector.
 */
function cssEscape(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}
