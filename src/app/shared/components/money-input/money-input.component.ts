import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

/** `^-?\d+(\.\d{1,2})?$` — the backend's own rule for a signed decimal amount. */
export const SIGNED_MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;
/** Unsigned variant, for amounts that may never be negative. */
export const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Validates a decimal money **string**. `Validators.pattern` would work, but a
 * named validator keeps the error key stable (`moneyFormat`) for 422 mapping and
 * documents that zero is rejected where the backend rejects it
 * (`not_in:0,0.00,-0.00`).
 */
export function moneyStringValidator(
  options: { signed?: boolean; nonZero?: boolean } = {},
): ValidatorFn {
  const pattern = options.signed ? SIGNED_MONEY_PATTERN : MONEY_PATTERN;

  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }

    const value = String(raw).trim();
    if (!pattern.test(value)) {
      return { moneyFormat: true };
    }

    // Compare textually — routing the value through Number() is exactly what
    // CLAUDE.md hard rule 6 forbids.
    if (options.nonZero && /^-?0+(\.0{1,2})?$/.test(value)) {
      return { moneyZero: true };
    }

    return null;
  };
}

/**
 * Decimal-string money input. **Text**, never `<input type="number">**: a number
 * input emits `25` or `2.5e1` and loses the string form the API requires
 * (commissions.md Constraint 14), and money is a `DECIMAL(10,2)` string
 * end-to-end (CLAUDE.md hard rule 6). The value bound to the form control is
 * always the raw string the operator typed, trimmed.
 *
 * `signed` only relaxes the mask; the sign carries real semantics on the
 * commission-adjustment ledger (negative = clawback), so callers surface it.
 */
@Component({
  selector: 'app-money-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => MoneyInputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="tagus-form-group without-icon app-money-input">
      <label class="d-block fw-medium gray-color" [attr.for]="inputId">
        {{ label() }}
        @if (required()) {
          <span>*</span>
        }
      </label>

      <mat-form-field
        appearance="fill"
        subscriptSizing="dynamic"
        hideRequiredMarker
        [class.mat-form-field-invalid]="!!error()"
      >
        @if (currencyLabel(); as currency) {
          <span matTextPrefix class="app-money-input__affix">{{ currency }}&nbsp;</span>
        }
        <input
          matInput
          type="text"
          inputmode="decimal"
          dir="ltr"
          [id]="inputId"
          [attr.placeholder]="hint() || null"
          [attr.aria-describedby]="hintId"
          [disabled]="disabled()"
          [required]="required()"
          [ngModel]="value()"
          (ngModelChange)="setValue($event)"
          (blur)="markTouched()"
        />
      </mat-form-field>

      <p class="gray-color app-money-input__format" [id]="hintId">
        {{ (signed() ? 'validation.moneySignedFormat' : 'validation.moneyFormat') | translate }}
      </p>

      @if (error(); as message) {
        <p class="app-field-error">{{ message | translate }}</p>
      }
    </div>
  `,
  styles: `
    .app-money-input__format {
      margin-block-start: 4px;
      margin-bottom: 0;
      font-size: var(--cj-text-xs);
    }

    .app-money-input__affix {
      color: var(--paragraphColor);
    }
  `,
})
export class MoneyInputComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly hint = input<string>('');
  readonly error = input<string | null>(null);
  readonly required = input(false);
  readonly signed = input(false);
  /** Resolved currency code shown as a prefix; display only, never submitted. */
  readonly currencyLabel = input<string | null>(null);

  readonly inputId = `app-money-input-${nextMoneyInputId++}`;
  readonly hintId = `app-money-input-hint-${nextMoneyInputId++}`;

  readonly value = signal('');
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

  setValue(raw: string): void {
    // Strip only whitespace and a stray grouping separator; everything else the
    // operator typed is preserved so the pattern validator can report it.
    const value = (raw ?? '').replace(/[\s,]/g, '');
    this.value.set(value);
    this.onChange(value);
  }

  markTouched(): void {
    this.onTouched();
  }
}

let nextMoneyInputId = 0;
