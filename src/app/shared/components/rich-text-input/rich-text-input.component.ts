import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormsModule, NgControl } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { QuillEditorComponent } from 'ngx-quill';

import { fieldError } from '@shared/forms/form-errors';
import { RICH_TEXT_FORMATS, RICH_TEXT_MODULES } from '@shared/forms/rich-text.config';

/**
 * A labelled rich-text control for a reactive form.
 *
 * `settings-form` embeds Quill directly because it builds its controls from a
 * server-described entry list; this is the same editor for the hand-written
 * forms — CMS page content, content blocks — where a plain `formControlName`
 * is what the template has.
 *
 * `[sanitize]="true"` and the short {@link RICH_TEXT_FORMATS} list are what
 * keep pasted markup from reaching the storefront: Quill drops any format not
 * on that list, on paste as well as on typing.
 */
@Component({
  selector: 'app-rich-text-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, QuillEditorComponent, TranslatePipe],
  template: `
    <div class="tagus-form-group without-icon">
      <!--
        Not a <label for>: the thing a reader edits is Quill's contenteditable
        div, which a label cannot target. The editor root points back here
        with aria-labelledby instead (see syncEditorAria).
      -->
      <label class="d-block mb-12 fw-medium gray-color" [id]="labelId">
        {{ label() }}
        @if (required()) {
          <span>*</span>
        }
      </label>

      <quill-editor
        class="rich-text-input__editor"
        format="html"
        theme="snow"
        [id]="inputId"
        [ngModel]="value()"
        [modules]="modules"
        [formats]="formats"
        [placeholder]="placeholder()"
        [readOnly]="disabled()"
        [sanitize]="true"
        [trackChanges]="'user'"
        [defaultEmptyValue]="''"
        (onEditorCreated)="onEditorCreated($event)"
        (onContentChanged)="onEditorChange($event.html)"
        (onBlur)="onTouched()"
      />

      @if (hint()) {
        <p class="muted-color mt-8 mb-0" [id]="hintId">{{ hint() }}</p>
      }

      <!--
        Owned here for the same reason as app-date-field: there is no
        mat-form-field around Quill, so nothing else would ever render the
        control's error.
      -->
      @if (errorMessage(); as message) {
        <p class="rich-text-input__error mat-mdc-form-field-error" role="alert" [id]="errorId">
          {{ message | translate }}
        </p>
      }
    </div>
  `,
  styles: `
    .rich-text-input__error {
      margin: 6px 0 0;
      font-size: var(--cj-text-xs);
      color: var(--dangerColor);
    }

    .rich-text-input__editor ::ng-deep .ql-container {
      min-height: 180px;
      border-end-start-radius: 5px;
      border-end-end-radius: 5px;
      font-family: inherit;
      font-size: var(--cj-text-md);
    }

    .rich-text-input__editor ::ng-deep .ql-toolbar,
    .rich-text-input__editor ::ng-deep .ql-container {
      border-color: var(--appBorderColor);
    }

    .rich-text-input__editor ::ng-deep .ql-toolbar {
      border-start-start-radius: 5px;
      border-start-end-radius: 5px;
      background-color: var(--appMutedSurfaceColor);
    }

    /* Quill's own chrome is light-only by default; these follow the tokens. */
    :host-context(body.dark-theme) .rich-text-input__editor ::ng-deep .ql-toolbar {
      background-color: var(--appElevatedSurfaceColor);
    }

    :host-context(body.dark-theme) .rich-text-input__editor ::ng-deep .ql-stroke {
      stroke: var(--paragraphColor);
    }

    :host-context(body.dark-theme) .rich-text-input__editor ::ng-deep .ql-fill {
      fill: var(--paragraphColor);
    }

    :host-context(body.dark-theme) .rich-text-input__editor ::ng-deep .ql-picker-label {
      color: var(--paragraphColor);
    }
  `,
})
export class RichTextInputComponent implements ControlValueAccessor, OnInit {
  private static nextId = 0;

  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly hint = input('');
  readonly required = input(false);

  readonly inputId = `app-rich-text-${RichTextInputComponent.nextId++}`;
  readonly labelId = `${this.inputId}-label`;
  readonly hintId = `${this.inputId}-hint`;
  readonly errorId = `${this.inputId}-error`;
  readonly modules = RICH_TEXT_MODULES;
  readonly formats = [...RICH_TEXT_FORMATS];

  readonly value = signal('');
  readonly disabled = signal(false);

  /**
   * Bumped on every control event. `fieldError` reads plain control state,
   * which is not reactive, so this is what makes `errorMessage` recompute.
   */
  private readonly controlRevision = signal(0);
  private readonly editorRoot = signal<HTMLElement | null>(null);

  readonly errorMessage = computed(() => {
    this.controlRevision();
    const control = this.ngControl?.control;
    return control ? fieldError(control) : null;
  });

  private onChange: (value: string) => void = () => undefined;
  onTouched: () => void = () => undefined;

  constructor() {
    // Registered here rather than through NG_VALUE_ACCESSOR so the control can
    // be injected and its error rendered, as app-entity-select does.
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }

    effect(() => this.syncEditorAria());
  }

  ngOnInit(): void {
    this.ngControl?.control?.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.controlRevision.update((value) => value + 1);
      this.changeDetector.markForCheck();
    });
  }

  /** Quill's editable root does not exist until the editor is built. */
  onEditorCreated(editor: { root: HTMLElement }): void {
    this.editorRoot.set(editor.root);
  }

  /**
   * Quill's root is a contenteditable div, so the usual label `for` / input
   * `aria-*` attributes must be set on it by hand. Re-run whenever the root,
   * hint, or error changes so a stale error id never dangles.
   */
  private syncEditorAria(): void {
    const root = this.editorRoot();
    if (!root) {
      return;
    }

    const message = this.errorMessage();
    const describedBy = [this.hint() ? this.hintId : null, message ? this.errorId : null]
      .filter(Boolean)
      .join(' ');

    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    root.setAttribute('aria-labelledby', this.labelId);
    this.setOrRemove(root, 'aria-describedby', describedBy || null);
    this.setOrRemove(root, 'aria-invalid', message ? 'true' : null);
    this.setOrRemove(root, 'aria-required', this.required() ? 'true' : null);
  }

  private setOrRemove(element: HTMLElement, name: string, value: string | null): void {
    if (value === null) {
      element.removeAttribute(name);
    } else {
      element.setAttribute(name, value);
    }
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  /**
   * Quill reports an empty document as `<p><br></p>`, which is not empty to a
   * `required` validator but is empty to a reader. It is normalised to `''` so
   * the two agree.
   */
  onEditorChange(html: string | null): void {
    const next = html === null || html === '<p><br></p>' ? '' : html;
    this.value.set(next);
    this.onChange(next);
  }
}
