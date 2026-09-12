import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { QuillEditorComponent } from 'ngx-quill';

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
  imports: [FormsModule, QuillEditorComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextInputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="tagus-form-group without-icon">
      <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId">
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
        (onContentChanged)="onEditorChange($event.html)"
        (onBlur)="onTouched()"
      />

      @if (hint()) {
        <p class="muted-color mt-8 mb-0">{{ hint() }}</p>
      }
    </div>
  `,
  styles: `
    .rich-text-input__editor ::ng-deep .ql-container {
      min-height: 180px;
      border-end-start-radius: 5px;
      border-end-end-radius: 5px;
      font-family: inherit;
      font-size: 14px;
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
export class RichTextInputComponent implements ControlValueAccessor {
  private static nextId = 0;

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly hint = input('');
  readonly required = input(false);

  readonly inputId = `app-rich-text-${RichTextInputComponent.nextId++}`;
  readonly modules = RICH_TEXT_MODULES;
  readonly formats = [...RICH_TEXT_FORMATS];

  readonly value = signal('');
  readonly disabled = signal(false);

  private onChange: (value: string) => void = () => undefined;
  onTouched: () => void = () => undefined;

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
