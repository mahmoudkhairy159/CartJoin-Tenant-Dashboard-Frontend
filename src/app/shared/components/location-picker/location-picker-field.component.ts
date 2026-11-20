import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { DecimalPipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';

import { GeocodedAddresses, LatLng } from '@core/maps/geocoding.service';
import { I18nService } from '@core/i18n/i18n.service';
import { GoogleMapsLoader } from '@core/maps/google-maps-loader.service';
import { fieldError } from '@shared/forms/form-errors';
import {
  LocationPickerDialogComponent,
  LocationPickerDialogData,
  LocationPickerResult,
} from './location-picker-dialog.component';

let nextLocationPickerId = 0;

/**
 * The "Select location" control: a read-only pill showing the chosen point,
 * with a target icon that opens the map dialog.
 *
 * Its form value is the `{ latitude, longitude }` pair — the two fields the
 * branch address payload actually carries. Reverse-geocoded street addresses
 * are *not* part of the value; they are emitted separately through
 * {@link addressesResolved} so the host decides whether to prefill its own
 * translatable address fields.
 *
 * With no Maps key configured the control renders two plain number inputs
 * instead, so a branch can still be created (see `GoogleMapsLoader`).
 */
@Component({
  selector: 'app-location-picker-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, TranslatePipe],
  template: `
    <div class="tagus-form-group without-icon location-picker">
      <label class="d-block mb-12 fw-medium gray-color" [attr.for]="triggerId">
        {{ label() }}
        @if (required()) {
          <span>*</span>
        }
      </label>

      <button
        type="button"
        class="location-picker__trigger"
        [id]="triggerId"
        [class.is-empty]="!value()"
        [class.is-invalid]="errorMessage()"
        [disabled]="disabled()"
        [attr.aria-describedby]="describedBy()"
        [attr.aria-invalid]="errorMessage() ? 'true' : null"
        data-testid="open-location-picker"
        (click)="openPicker()"
        (blur)="markTouched()"
      >
        <i class="ri-focus-3-line location-picker__icon" aria-hidden="true"></i>
        <span class="location-picker__value">
          @if (displayText(); as text) {
            <!-- dir="auto" per address: a Latin address inside an RTL page
                 otherwise has its leading house number flung to the end. -->
            <bdi dir="auto">{{ text }}</bdi>
          } @else if (value(); as point) {
            <!-- A point with no resolved address: show the raw pair rather
                 than an empty pill, so the operator can see it is set. -->
            <bdi dir="ltr"
              >{{ point.latitude | number: '1.0-7' }}, {{ point.longitude | number: '1.0-7' }}</bdi
            >
          } @else {
            {{ placeholder() || ('locationPicker.empty' | translate) }}
          }
        </span>
      </button>

      @if (!mapsAvailable) {
        <!-- The control still works: the dialog falls back to typed
             coordinates. Say why the map is missing rather than silently
             rendering a different control. -->
        <p class="location-picker__hint" [id]="hintId">
          <i class="ri-information-line" aria-hidden="true"></i>
          {{ 'locationPicker.keyMissing' | translate }}
        </p>
      }

      @if (errorMessage(); as message) {
        <p class="location-picker__error" [id]="errorId" role="alert">{{ message | translate }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .location-picker__trigger {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 48px;
      padding-inline: 16px;
      background-color: var(--appSurfaceColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: 8px;
      color: var(--blackColor);
      font-size: var(--cj-text-md);
      text-align: start;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .location-picker__trigger:hover:not(:disabled),
    .location-picker__trigger:focus-visible {
      border-color: var(--heraBlueColor);
    }

    .location-picker__trigger:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .location-picker__trigger.is-empty .location-picker__value {
      color: var(--appMutedTextColor);
    }

    .location-picker__trigger.is-invalid {
      border-color: var(--dangerColor);
    }

    .location-picker__value {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* The target reticle from the design: always danger-red, filled once a
       point is chosen.

       Must opt out of Tagus leading-icon absolute offsets on form-group icons
       (left/right -38px). Otherwise the reticle is yanked outside the pill
       toward the sidebar in RTL and steals clicks from the nav expansion
       chevron, opening this dialog instead. Same class of bug as the
       date/time suffix fix in styles/_form.scss. */
    .location-picker__icon {
      position: static;
      inset: auto;
      flex: 0 0 auto;
      color: var(--dangerColor);
      font-size: var(--cj-text-lg);
      line-height: 1;
    }

    .location-picker__hint {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 6px 0 0;
      color: var(--paragraphColor);
      font-size: var(--cj-text-xs);
      line-height: 1.4;
    }

    .location-picker__hint i {
      flex: 0 0 auto;
      font-size: var(--cj-text-md);
    }

    .location-picker__error {
      margin: 4px 0 0;
      color: var(--dangerColor);
      font-size: var(--mat-form-field-subscript-text-size, 0.75rem);
      line-height: var(--mat-form-field-subscript-text-line-height, 1rem);
    }

    :host-context(body.dark-theme) .location-picker__trigger {
      background-color: var(--appElevatedSurfaceColor);
      border-color: var(--appControlBorderColor);
      color: var(--appHeadingColor);
    }
  `,
})
export class LocationPickerFieldComponent implements ControlValueAccessor, OnInit {
  private readonly dialog = inject(MatDialog);
  private readonly loader = inject(GoogleMapsLoader);
  private readonly i18n = inject(I18nService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });

  readonly label = input.required<string>();
  readonly placeholder = input<string>('');
  readonly required = input(false);

  /**
   * The reverse-geocoded street address per locale, emitted whenever the
   * operator confirms a pin. Kept out of the form value because the address is
   * translatable and separately editable — the host decides what to do with it.
   */
  readonly addressesResolved = output<GeocodedAddresses>();

  /** Locales to reverse-geocode into, in the order the host renders them. */
  readonly locales = input<readonly string[]>(['en']);

  /**
   * Human-readable text for an already-stored point — on edit, the branch's
   * saved address. The pill prefers this over raw coordinates, matching the
   * design. A freshly picked point overrides it with what geocoding returned.
   */
  readonly displayLabel = input<string | null>(null);

  readonly value = signal<LatLng | null>(null);
  readonly disabled = signal(false);
  /** Address resolved by the picker this session; beats `displayLabel`. */
  private readonly pickedAddress = signal<string | null>(null);

  /** What the pill shows: the just-picked address, else the stored one. */
  readonly displayText = computed(() => {
    if (!this.value()) {
      return null;
    }
    return this.pickedAddress() ?? this.displayLabel() ?? null;
  });

  readonly triggerId = `location-picker-${nextLocationPickerId}`;
  readonly errorId = `location-picker-error-${nextLocationPickerId}`;
  readonly hintId = `location-picker-hint-${nextLocationPickerId++}`;

  readonly mapsAvailable = this.loader.isConfigured;

  private onChange: (value: LatLng | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
  }

  ngOnInit(): void {
    // NOT in the constructor: `FormControlDirective` assigns `ngControl.control`
    // in its own ngOnChanges, which runs later. Subscribing too early binds to
    // `undefined` and the pill never re-renders when the control becomes
    // touched or invalid. Mirrors `entity-select`.
    this.ngControl?.control?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.changeDetector.markForCheck());
  }

  writeValue(value: LatLng | null): void {
    this.value.set(value ?? null);
    if (!value) {
      // A reset must not leave last session's address label behind.
      this.pickedAddress.set(null);
    }
  }

  registerOnChange(fn: (value: LatLng | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  markTouched(): void {
    this.onTouched();
  }

  /**
   * The locale the pill and preview should read in: the UI language when the
   * field offers it, else the first declared locale.
   */
  private preferredLocale(): string {
    const language = this.i18n.language();
    const locales = this.locales();
    return locales.includes(language) ? language : (locales[0] ?? 'en');
  }

  errorMessage(): string | null {
    const control = this.ngControl?.control;
    return control ? fieldError(control) : null;
  }

  /** The error takes precedence; the key hint applies when there is no error. */
  describedBy(): string | null {
    if (this.errorMessage()) {
      return this.errorId;
    }
    return this.mapsAvailable ? null : this.hintId;
  }

  openPicker(): void {
    if (this.disabled()) {
      return;
    }

    const data: LocationPickerDialogData = {
      initial: this.value(),
      locales: this.locales(),
      previewLocale: this.preferredLocale(),
    };

    this.dialog
      .open<
        LocationPickerDialogComponent,
        LocationPickerDialogData,
        LocationPickerResult | undefined
      >(LocationPickerDialogComponent, {
        data,
        width: '760px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        this.markTouched();
        if (!result) {
          return;
        }

        this.commit({ latitude: result.latitude, longitude: result.longitude });
        const preferred = this.preferredLocale();
        this.pickedAddress.set(
          result.addresses[preferred] ?? Object.values(result.addresses)[0] ?? null,
        );
        this.addressesResolved.emit(result.addresses);
      });
  }

  private commit(value: LatLng | null): void {
    this.value.set(value);
    this.onChange(value);
  }
}
