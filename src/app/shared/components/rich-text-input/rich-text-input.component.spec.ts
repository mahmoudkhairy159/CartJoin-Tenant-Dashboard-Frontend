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

// Quill bootstraps a full editor surface per instance; in jsdom that costs far
// more than the 5s default, so this suite gets its own budget.
describe('RichTextInputComponent', { timeout: 60_000 }, () => {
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
    await waitForEditor();
    fixture.detectChanges();
  });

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

  function richText(): RichTextInputComponent {
    return fixture.debugElement.query(By.directive(RichTextInputComponent)).componentInstance;
  }

  async function waitForEditor(): Promise<void> {
    const deadline = Date.now() + 30_000;
    while (!query('.ql-editor')) {
      if (Date.now() > deadline) {
        throw new Error('Quill editor did not initialise');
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
