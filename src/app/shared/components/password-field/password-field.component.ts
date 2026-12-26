import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { evaluatePasswordPolicy } from '@shared/validators/password-policy.validator';

@Component({
  selector: 'app-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PasswordFieldComponent),
      multi: true,
    },
  ],
  template: `
    <div class="tagus-form-group without-icon password-field">
      <!--
        One visible label only. Tagus's demo pairs an outer <label> with a
        <mat-label> carrying the same words, which floats into the field and
        collides with the value once typed. The outer label stays (it is the
        scannable one and owns the label/for pairing); the hint becomes a
        placeholder that clears on input.
      -->
      <div class="password-field__label-row">
        <label class="d-block fw-medium gray-color" [attr.for]="inputId">
          {{ label() }}
          @if (required()) {
            <span>*</span>
          }
        </label>
        <ng-content select="[passwordFieldAction]" />
      </div>
      <mat-form-field
        [appearance]="appearance()"
        subscriptSizing="dynamic"
        hideRequiredMarker
        [class.mat-form-field-invalid]="!!error()"
      >
        <input
          matInput
          [id]="inputId"
          [attr.placeholder]="hint() || null"
          [type]="visible() ? 'text' : 'password'"
          [disabled]="disabled()"
          [required]="required()"
          [ngModel]="value()"
          [ngModelOptions]="{ standalone: true }"
          (ngModelChange)="setValue($event)"
          [attr.autocomplete]="autocomplete()"
          [attr.aria-describedby]="showPolicy() ? policyId : null"
          (blur)="markTouched()"
        />
        <button
          mat-icon-button
          matSuffix
          type="button"
          [attr.aria-label]="
            (visible() ? 'passwordPolicy.hide' : 'passwordPolicy.show') | translate
          "
          [attr.aria-pressed]="visible()"
          (click)="visible.set(!visible())"
        >
          <i [class]="visible() ? 'ri-eye-off-line' : 'ri-eye-line'" aria-hidden="true"></i>
        </button>
      </mat-form-field>
    </div>

    @if (error(); as message) {
      <p class="app-field-error">{{ message | translate }}</p>
    }

    @if (showPolicy()) {
      <ul class="policy" [id]="policyId">
        @for (rule of rules(); track rule.key) {
          <li [class.policy__rule--met]="rule.met">
            <i
              [class]="rule.met ? 'ri-checkbox-circle-line' : 'ri-close-circle-line'"
              aria-hidden="true"
            ></i>
            {{ rule.label | translate }}
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './password-field.component.scss',
})
export class PasswordFieldComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  /**
   * Hint shown inside the empty field (maps to the native placeholder attribute).
   * Named `hint` rather than `placeholder` so templates that also bind
   * `[placeholder]` on a sibling `matInput` do not confuse the checker.
   */
  readonly hint = input<string>('');
  /**
   * Translation key for the field's error, rendered inside the component so a
   * password field fails exactly like a plain one: red border, message tight
   * under the input. Callers used to render this as a sibling element, which
   * left it stranded below Material's reserved subscript space and never
   * marked the field itself invalid.
   */
  readonly error = input<string | null>(null);
  readonly confirmation = input('');
  readonly showPolicy = input(false);
  readonly required = input(false);
  readonly appearance = input<'fill' | 'outline'>('fill');
  /**
   * Must be set per usage: `current-password` for sign-in and the old-password
   * field, `new-password` everywhere a password is being chosen. Getting this
   * wrong stops password managers offering generation and makes them autofill
   * the existing password into a "new password" box.
   */
  readonly autocomplete = input<'current-password' | 'new-password'>('current-password');
  readonly policyId = `app-password-policy-${nextPolicyId++}`;
  readonly inputId = `app-password-field-${nextPolicyId++}`;
  readonly value = signal('');
  readonly visible = signal(false);
  readonly disabled = signal(false);

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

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

  setValue(value: string): void {
    this.value.set(value);
    this.onChange(value);
  }

  markTouched(): void {
    this.onTouched();
  }

  rules(): readonly { key: string; label: string; met: boolean }[] {
    const policy = evaluatePasswordPolicy(this.value(), this.confirmation() || this.value());
    return [
      { key: 'min', label: 'passwordPolicy.minLength', met: policy.minLength },
      { key: 'max', label: 'passwordPolicy.maxLength', met: policy.maxLength },
      { key: 'lower', label: 'passwordPolicy.lowercase', met: policy.lowercase },
      { key: 'upper', label: 'passwordPolicy.uppercase', met: policy.uppercase },
      { key: 'digit', label: 'passwordPolicy.digit', met: policy.digit },
      { key: 'symbol', label: 'passwordPolicy.symbol', met: policy.symbol },
      {
        key: 'match',
        label: 'passwordPolicy.matchesConfirmation',
        met: policy.matchesConfirmation,
      },
    ];
  }
}

let nextPolicyId = 0;
