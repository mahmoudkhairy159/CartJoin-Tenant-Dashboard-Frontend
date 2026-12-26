import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { RichTextInputComponent } from './rich-text-input.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RichTextInputComponent],
  template: `
    <app-rich-text-input
      [formControl]="control"
      label="Content"
      hint="Keep it short"
      [required]="true"
    />
  `,
})
class RichTextHostComponent {
  readonly control = new FormControl('', { nonNullable: true, validators: [Validators.required] });
}

/**
 * Quill bootstraps a full editor surface per instance; in jsdom that costs
 * far more than Vitest's 5s default, so this suite gets its own budget.
 *
 * The budget has to be granted **twice**. `describe`'s `timeout` option
 * raises the limit for the `it` bodies only; hooks keep the separate
 * `hookTimeout`, which defaults to 10s and is not configured in this repo.
 * All of the expensive work here — compiling the host, building the editor,
 * waiting for its async init — happens in `beforeEach`, so that 10s was the
 * limit that actually applied, and under the parallel load of the full suite
 * Quill's dynamic `import('quill')` could exceed it. Vitest reports a hook
 * timeout against the suite's first test, which is why this looked like one
 * flaky assertion rather than a suite-wide budget problem.
 */
const QUILL_BUDGET_MS = 60_000;

describe('RichTextInputComponent', { timeout: QUILL_BUDGET_MS }, () => {
  let fixture: ComponentFixture<RichTextHostComponent>;
  let host: RichTextHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RichTextHostComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(RichTextHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    // ngx-quill builds the editor after a dynamic import('quill'), so the
    // editable root appears a few macrotasks later than the first render.
    await waitForEditorAria();
    fixture.detectChanges();
    // Second argument: the hook's own timeout, which `describe`'s does not
    // cover. Without it this hook is capped at 10s while its body may need
    // far longer on a loaded machine.
  }, QUILL_BUDGET_MS);

  it('names the editable root by the visible label and describes it by the hint', () => {
    const root = editorRoot();
    const label = query(`[id="${root.getAttribute('aria-labelledby')}"]`);
    const hint = query(`[id="${root.getAttribute('aria-describedby')}"]`);

    expect(root.getAttribute('role')).toBe('textbox');
    expect(label?.textContent).toContain('Content');
    expect(hint?.textContent).toContain('Keep it short');
    expect(root.getAttribute('aria-required')).toBe('true');
    expect(root.getAttribute('aria-invalid')).toBeNull();
  });

  it('renders the control error only once touched, and links it from the root', () => {
    const component = richText();
    expect(query(`[id="${component.errorId}"]`)).toBeNull();

    host.control.markAsTouched();
    fixture.detectChanges();

    const error = query(`[id="${component.errorId}"]`);
    const root = editorRoot();
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent).toContain('validation.required');
    expect(root.getAttribute('aria-describedby')?.split(' ')).toEqual([
      component.hintId,
      component.errorId,
    ]);
    expect(root.getAttribute('aria-invalid')).toBe('true');
  });

  it('normalises an empty Quill document to an empty string', () => {
    const component = richText();
    component.onEditorChange('<p><br></p>');
    expect(host.control.value).toBe('');
  });

  it('offers clear formatting without registering it as a document format', () => {
    expect(richText().formats).not.toContain('clean');
    expect(richText().modules.toolbar).toContainEqual(['clean']);
    expect(query('.ql-clean')).toBeTruthy();
  });

  function richText(): RichTextInputComponent {
    return fixture.debugElement.query(By.directive(RichTextInputComponent)).componentInstance;
  }

  /**
   * Waits for the editable root to be **wired**, not merely present.
   *
   * These are two different moments: `.ql-editor` is in the DOM as soon as
   * Quill builds it, but the aria attributes come from an effect gated on
   * `editorRoot()`, which is only set when ngx-quill emits
   * `(onEditorCreated)` — and the effect then needs a change-detection pass
   * of its own. `aria-labelledby` is the precondition the first spec's
   * assertions actually depend on, so it is what this watches for.
   *
   * This closes a real gap, but it is **not** what made the suite flaky —
   * that was the hook timeout described above. Waiting on the DOM node alone
   * was a latent race, never an observed one.
   *
   * The 30s deadline stays below the hook's budget so a genuine init failure
   * reports the message below rather than a bare "hook timed out".
   */
  async function waitForEditorAria(): Promise<void> {
    const deadline = Date.now() + 30_000;
    while (!query('.ql-editor[aria-labelledby]')) {
      if (Date.now() > deadline) {
        throw new Error(
          query('.ql-editor')
            ? 'Quill editor initialised but its aria attributes were never applied'
            : 'Quill editor did not initialise',
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
      fixture.detectChanges();
    }
  }

  function editorRoot(): HTMLElement {
    return query('.ql-editor') as HTMLElement;
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});
