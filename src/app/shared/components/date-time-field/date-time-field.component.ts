import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';

/** A date and time pair with the local wall-clock value expected by existing forms. */
@Component({
  selector: 'app-date-time-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateFieldComponent, FormsModule, MatButtonModule, TimeFieldComponent, TranslatePipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateTimeFieldComponent),
      multi: true,
    },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateTimeFieldComponent), multi: true },
  ],
  template: `
    <fieldset
      class="date-time-field"
      [attr.aria-describedby]="message() ? inputId() + '-error' : null"
    >
      <legend class="fw-medium gray-color">
        {{ label() }}
        @if (required()) {
          <span class="date-time-field__required">*</span>
        }
      </legend>

      <div class="date-time-field__parts" (focusout)="markTouched()">
        <app-date-field
          [compact]="true"
          [inputId]="inputId()"
          [testId]="testId()"
          [label]="'pickers.date' | translate"
          [ngModel]="date()"
          [ngModelOptions]="{ standalone: true }"
          [disabled]="disabled()"
          (ngModelChange)="changePart('date', $event)"
        />
        <app-time-field
          [compact]="true"
          [inputId]="inputId() + '-time'"
          [testId]="testId() ? testId() + '-time' : ''"
          [label]="'pickers.time' | translate"
          [ngModel]="time()"
          [ngModelOptions]="{ standalone: true }"
          [disabled]="disabled()"
          (ngModelChange)="changePart('time', $event)"
        />
      </div>

      @if (message(); as errorMessage) {
        <p class="date-time-field__error" [id]="inputId() + '-error'" role="alert">
          {{ errorMessage | translate }}
        </p>
      }
      @if ((date() || time()) && !disabled()) {
        <button mat-button type="button" class="date-time-field__clear" (click)="clear()">
          {{ 'pickers.clear' | translate }}
        </button>
      }
    </fieldset>
  `,
  styles: `
    :host {
      display: block;
    }

    .date-time-field {
      min-inline-size: 0;
      margin: 0 0 18px;
      padding: 0;
      border: 0;
    }

    legend {
      margin-block-end: 8px;
      padding: 0;
    }

    .date-time-field__parts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
      gap: 8px 12px;
    }

    .date-time-field__clear {
      margin-block-start: 4px;
    }

    .date-time-field__error {
      margin: 6px 0 0;
      font-size: var(--cj-text-xs);
    }

    .date-time-field__required,
    .date-time-field__error {
      color: var(--appNegativeColor);
    }
  `,
})
export class DateTimeFieldComponent implements ControlValueAccessor, Validator {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly testId = input('');
  readonly required = input(false);
  readonly error = input<string | null>(null);

  readonly date = signal('');
  readonly time = signal('');
  readonly disabled = signal(false);
  readonly incomplete = computed(() => Boolean(this.date()) !== Boolean(this.time()));
  readonly message = computed(() =>
    this.incomplete() ? 'pickers.dateTimeIncomplete' : this.error(),
  );

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    const [date = '', time = ''] = value?.split('T') ?? [];
    this.date.set(date);
    this.time.set(time.slice(0, 5));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  validate(): ValidationErrors | null {
    return this.incomplete() ? { dateTimeIncomplete: true } : null;
  }

  markTouched(): void {
    this.onTouched();
  }

  changePart(part: 'date' | 'time', value: string): void {
    this[part].set(value);
    const date = this.date();
    const time = this.time();
    this.onChange(date && time ? `${date}T${time}` : '');
  }

  clear(): void {
    this.writeValue('');
    this.onChange('');
    this.markTouched();
  }
}
