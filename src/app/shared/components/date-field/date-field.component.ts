import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DateAdapter, ErrorStateMatcher, provideNativeDateAdapter } from '@angular/material/core';
import {
  MatDatepickerInputEvent,
  MatDatepickerIntl,
  MatDatepickerModule,
} from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import {
  APP_PICKER_DATE_FORMATS,
  formatDateOnly,
  materialPickerLocale,
  parseDateOnly,
} from '@shared/utils/picker-value';

let nextDateFieldId = 0;
let nextDateFieldErrorId = 0;

/** Tagus fill-form wrapper around Material's calendar. The form value is always `YYYY-MM-DD`. */
@Component({
  selector: 'app-date-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDatepickerModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [
    ...provideNativeDateAdapter(APP_PICKER_DATE_FORMATS),
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateFieldComponent),
      multi: true,
    },
    // See TimeFieldComponent: mat-form-field renders its subscript from the
    // control's errorState, not from the presence of a <mat-error>.
    {
      provide: ErrorStateMatcher,
      useExisting: forwardRef(() => DateFieldComponent),
    },
  ],
  template: `
    <div class="tagus-form-group date-field" [class.without-icon]="!icon()">
      <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId()">
        {{ label() }}
        @if (required()) {
          <span>*</span>
        }
      </label>
      <mat-form-field
        class="date-input"
        [appearance]="appearance()"
        subscriptSizing="dynamic"
        hideRequiredMarker
        [class.mat-form-field-invalid]="!!error()"
      >
        @if (icon()) {
          <i [class]="icon()" class="date-field__suffix-icon" aria-hidden="true"></i>
        }
        <mat-label>{{ placeholder() || label() }}</mat-label>
        <input
          matInput
          [id]="inputId()"
          [attr.data-testid]="testId() || null"
          [matDatepicker]="picker"
          [value]="pickerValue()"
          [min]="minDate()"
          [max]="maxDate()"
          [disabled]="disabled()"
          [required]="required()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="error() ? errorId : null"
          readonly
          class="date-field__input"
          (click)="picker.open()"
          (focus)="picker.open()"
          (dateInput)="onDateInput($event)"
          (blur)="markTouched()"
          (keydown.enter)="picker.open(); $event.preventDefault()"
          (keydown.arrowdown)="picker.open(); $event.preventDefault()"
        />
        <mat-datepicker-toggle
          matIconSuffix
          [for]="picker"
          [attr.aria-label]="'pickers.openDate' | translate"
        />
        <mat-datepicker #picker [startView]="startView()" [touchUi]="touchUi()" />
        @if (hint()) {
          <mat-hint>{{ hint() }}</mat-hint>
        }
      </mat-form-field>

      <!--
        Same reason as app-time-field: mat-form-field only shows a <mat-error>
        when the *input* reports errorState, and MatInput.ngDoCheck() only
        recomputes that when the input owns an NgControl. The control lives on
        this wrapper (it is the CVA), so the inner input never has one.
      -->
      @if (error(); as message) {
        <p class="date-field__error mat-mdc-form-field-error" role="alert" [id]="errorId">
          {{ message | translate }}
        </p>
      }
    </div>
  `,
  styles: `
    /* Read-only by design — the calendar is the only way to set a value. */
    .date-field__input {
      cursor: pointer;
    }

    .date-field__error {
      margin: 6px 0 0;
      font-size: 12px;
      color: var(--dangerColor);
    }

    /*
      Tagus styles .tagus-form-group i as a *leading* icon: absolutely
      positioned at left:-38px, outside the field, with a matching RTL rule at
      right:-38px. Our picker icon is a suffix that lives inside the field, so
      it must opt out of that positioning entirely — inheriting it threw the
      icon outside the rounded border (on the left in both directions, because
      the base rule is physical).
    */
    .date-field__suffix-icon {
      position: static;
      inset: auto;
      font-size: 20px;
      line-height: 1;
    }
    :host,
    .date-field mat-form-field {
      display: block;
      width: 100%;
    }
  `,
})
export class DateFieldComponent implements ControlValueAccessor, ErrorStateMatcher {
  private readonly adapter = inject<DateAdapter<Date>>(DateAdapter);
  private readonly datepickerIntl = inject(MatDatepickerIntl);
  private readonly i18n = inject(I18nService);

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly hint = input('');
  readonly error = input<string | null>(null);
  readonly required = input(false);
  readonly icon = input('');
  readonly appearance = input<'fill' | 'outline'>('fill');
  readonly min = input<string | Date | null>(null);
  readonly max = input<string | Date | null>(null);
  readonly startView = input<'month' | 'year' | 'multi-year'>('month');
  readonly touchUi = input(false);
  readonly inputId = input(`app-date-field-${nextDateFieldId++}`);

  /**
   * Own counter: `nextDateFieldId` only advances when `inputId` falls back to
   * its default, so fields given an explicit id would share one error id.
   */
  readonly errorId = `app-date-field-error-${nextDateFieldErrorId++}`;
  readonly testId = input('');

  readonly pickerValue = signal<Date | null>(null);
  readonly disabled = signal(false);
  readonly minDate = computed(() => this.toDate(this.min()));
  readonly maxDate = computed(() => this.toDate(this.max()));

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    effect(() => {
      const language = this.i18n.language();
      this.i18n.catalogueVersion();
      this.adapter.setLocale(materialPickerLocale(language));
      this.localizeCalendar();
    });
  }

  writeValue(value: string | null): void {
    this.pickerValue.set(value ? parseDateOnly(value) : null);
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

  onDateInput(event: MatDatepickerInputEvent<Date>): void {
    // `targetElement` is typed as HTMLElement, but a datepicker input event
    // always originates from the <input> it is bound to.
    const raw = (event.targetElement as HTMLInputElement).value.trim();
    const candidate = this.isValid(event.value)
      ? event.value
      : parseDateOnly(raw, this.i18n.language());
    this.pickerValue.set(candidate);
    this.onChange(candidate ? formatDateOnly(candidate) : raw);
  }

  markTouched(): void {
    this.onTouched();
  }

  private toDate(value: string | Date | null): Date | null {
    if (value instanceof Date) {
      return this.isValid(value) ? value : null;
    }
    return value ? parseDateOnly(value, this.i18n.language()) : null;
  }

  private isValid(value: Date | null): value is Date {
    return value instanceof Date && !Number.isNaN(value.getTime());
  }

  private localizeCalendar(): void {
    const intl = this.datepickerIntl;
    intl.calendarLabel = this.i18n.instant('pickers.calendarLabel');
    intl.openCalendarLabel = this.i18n.instant('pickers.openDate');
    intl.closeCalendarLabel = this.i18n.instant('pickers.closeDate');
    intl.prevMonthLabel = this.i18n.instant('pickers.previousMonth');
    intl.nextMonthLabel = this.i18n.instant('pickers.nextMonth');
    intl.prevYearLabel = this.i18n.instant('pickers.previousYear');
    intl.nextYearLabel = this.i18n.instant('pickers.nextYear');
    intl.prevMultiYearLabel = this.i18n.instant('pickers.previousYears');
    intl.nextMultiYearLabel = this.i18n.instant('pickers.nextYears');
    intl.switchToMonthViewLabel = this.i18n.instant('pickers.switchToMonth');
    intl.switchToMultiYearViewLabel = this.i18n.instant('pickers.switchToYear');
    intl.changes.next();
  }

  /** Drives mat-form-field's subscript from the host-supplied `error` input. */
  isErrorState(): boolean {
    return !!this.error();
  }
}
