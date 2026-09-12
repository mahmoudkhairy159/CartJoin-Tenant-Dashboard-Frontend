import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { fieldError } from '@shared/forms/form-errors';
import { filterTimezones } from '@shared/utils/timezone.util';

let nextTimezoneSelectId = 0;

@Component({
  selector: 'app-timezone-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  template: `
    <div class="tagus-form-group without-icon timezone-select" data-testid="geo-timezone">
      <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId">
        {{ label() }}
        @if (required()) {
          <span>*</span>
        }
      </label>
      <mat-form-field appearance="fill" subscriptSizing="dynamic" hideRequiredMarker>
        <mat-label>{{ placeholder() }}</mat-label>
        <input
          matInput
          type="text"
          dir="ltr"
          [id]="inputId"
          [value]="displayText()"
          [disabled]="disabled()"
          [required]="required()"
          [matAutocomplete]="autocomplete"
          autocomplete="off"
          (input)="onSearchInput($event)"
          (blur)="markTouched()"
        />
        <mat-autocomplete
          #autocomplete="matAutocomplete"
          (optionSelected)="selectZone($event.option.value)"
        >
          @for (zone of filteredZones(); track zone) {
            <mat-option [value]="zone">
              <span dir="ltr">{{ zone }}</span>
            </mat-option>
          }
        </mat-autocomplete>
        @if (errorMessage(); as error) {
          <mat-error>{{ error | translate }}</mat-error>
        }
      </mat-form-field>
    </div>
  `,
})
export class TimezoneSelectComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly required = input(false);

  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  readonly inputId = `timezone-select-${nextTimezoneSelectId++}`;

  readonly displayText = signal('');
  readonly filteredZones = signal<readonly string[]>(filterTimezones(''));
  readonly disabled = signal(false);

  readonly errorMessage = computed(() =>
    this.ngControl?.control ? fieldError(this.ngControl.control) : null,
  );

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
  }

  writeValue(value: string | null): void {
    const normalized = value ?? '';
    this.displayText.set(normalized);
    this.filteredZones.set(filterTimezones(normalized));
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

  onSearchInput(event: Event): void {
    const query = (event.target as HTMLInputElement).value;
    this.displayText.set(query);
    this.filteredZones.set(filterTimezones(query));
    this.onChange(query);
  }

  selectZone(zone: string): void {
    this.displayText.set(zone);
    this.onChange(zone);
    this.markTouched();
  }

  markTouched(): void {
    this.onTouched();
  }
}
