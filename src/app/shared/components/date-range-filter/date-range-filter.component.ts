import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateAdapter, provideNativeDateAdapter } from '@angular/material/core';
import { DateRange, MatDatepickerIntl, MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { twoElementRangeQueryValue } from '@shared/utils/list-query';
import {
  APP_PICKER_DATE_FORMATS,
  formatDateOnly,
  localizeCalendar,
  materialPickerLocale,
  parseDateOnly,
} from '@shared/utils/picker-value';

@Component({
  selector: 'app-date-range-filter',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDatepickerModule, MatFormFieldModule, ReactiveFormsModule, TranslatePipe],
  providers: [...provideNativeDateAdapter(APP_PICKER_DATE_FORMATS), MatDatepickerIntl],
  template: `
    <div
      class="tagus-form-group without-icon date-range-filter"
      role="group"
      [attr.aria-labelledby]="labelId()"
    >
      <mat-form-field appearance="fill" subscriptSizing="dynamic">
        <mat-date-range-input #rangeInput [rangePicker]="picker">
          <input
            matStartDate
            readonly
            [formControl]="start"
            [placeholder]="'pickers.from' | translate"
            [attr.aria-label]="'pickers.from' | translate"
            (dateChange)="selectionChanged = true"
            (click)="picker.open()"
            (keydown.enter)="picker.open(); $event.preventDefault()"
            (keydown.arrowdown)="picker.open(); $event.preventDefault()"
          />
          <input
            matEndDate
            readonly
            [formControl]="end"
            [placeholder]="'pickers.to' | translate"
            [attr.aria-label]="'pickers.to' | translate"
            (dateChange)="selectionChanged = true"
            (click)="picker.open()"
            (keydown.enter)="picker.open(); $event.preventDefault()"
            (keydown.arrowdown)="picker.open(); $event.preventDefault()"
          />
        </mat-date-range-input>
        <mat-datepicker-toggle matIconSuffix [for]="picker" />
        <mat-date-range-picker
          #picker
          (opened)="selectionChanged = false"
          (closed)="applySelection(rangeInput.value)"
        />
      </mat-form-field>
    </div>
  `,
  styles: `
    .date-range-filter {
      margin: 0;
    }

    mat-form-field {
      width: 100%;
    }

    input {
      cursor: pointer;
    }
  `,
})
export class DateRangeFilterComponent {
  private readonly adapter = inject<DateAdapter<Date>>(DateAdapter);
  private readonly intl = inject(MatDatepickerIntl);
  private readonly i18n = inject(I18nService);

  readonly value = input('');
  readonly labelId = input.required<string>();
  readonly rangeChange = output<string>();
  readonly start = new FormControl<Date | null>(null);
  readonly end = new FormControl<Date | null>(null);
  selectionChanged = false;

  constructor() {
    effect(() => this.restoreRange(this.value()));
    effect(() => {
      this.adapter.setLocale(materialPickerLocale(this.i18n.language()));
      this.i18n.catalogueVersion();
      localizeCalendar(this.intl, (key) => this.i18n.instant(key));
    });
  }

  applySelection(range: DateRange<Date> | null): void {
    if (!this.selectionChanged) {
      return;
    }

    if (!range?.start || !range.end) {
      this.restoreRange(this.value());
      return;
    }

    const start = formatDateOnly(range.start);
    const end = formatDateOnly(range.end);
    // The list endpoints use an inclusive timestamp range. Include the whole final day.
    const value = `${start} 00:00:00,${end} 23:59:59.999999`;
    if (value !== this.value()) {
      this.rangeChange.emit(value);
    }
  }

  private restoreRange(value: string): void {
    const range = twoElementRangeQueryValue(value);
    this.start.setValue(range ? parseDateOnly(range[0].slice(0, 10)) : null);
    this.end.setValue(range ? parseDateOnly(range[1].slice(0, 10)) : null);
  }
}
