import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { OverlayModule } from '@angular/cdk/overlay';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { normalizeClockTime } from '@shared/utils/clock-time';

let nextTimeFieldId = 0;
let nextTimeFieldErrorId = 0;

const HOURS_12 = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);

type Period = 'AM' | 'PM';

interface ClockParts {
  hour12: number;
  minute: number;
  period: Period;
}

/**
 * Tagus-styled time field with an hours / minutes / AM–PM column picker.
 *
 * Material's own `MatTimepicker` renders a single flat list at a fixed
 * interval, which makes picking an arbitrary minute a long scroll. Three
 * columns keep every minute one click away.
 *
 * The form value is always the platform's wire format — `HH:mm`, 24-hour —
 * regardless of what the input displays.
 */
@Component({
  selector: 'app-time-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [OverlayModule, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TimeFieldComponent),
      multi: true,
    },
    // mat-form-field renders its subscript <mat-error> from the control's
    // errorState, not from the presence of the element. Hosts drive validity
    // through the `error` input here — the range rules live on the parent —
    // so the matcher has to answer from that.
    {
      provide: ErrorStateMatcher,
      useExisting: forwardRef(() => TimeFieldComponent),
    },
  ],
  template: `
    <div class="tagus-form-group time-field without-icon" [class.time-field--compact]="compact()">
      <label class="d-block mb-12 fw-medium gray-color" [attr.for]="inputId()">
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
        cdkOverlayOrigin
        #origin="cdkOverlayOrigin"
        [class.mat-form-field-invalid]="!!error()"
      >
        <input
          matInput
          #field
          [id]="inputId()"
          [attr.data-testid]="testId() || null"
          [value]="displayValue()"
          [disabled]="disabled()"
          [placeholder]="compact() ? placeholder() : ''"
          [required]="required()"
          [attr.aria-label]="ariaLabel() || label()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="describedByIds()"
          [attr.aria-expanded]="panelOpen()"
          aria-haspopup="dialog"
          readonly
          class="time-field__input"
          (click)="open()"
          (focus)="open()"
          (blur)="markTouched()"
          (keydown.escape)="close()"
          (keydown.enter)="focusOptions($event)"
          (keydown.arrowdown)="focusOptions($event)"
        />
        <button
          matIconSuffix
          mat-icon-button
          type="button"
          class="time-field__toggle"
          [disabled]="disabled()"
          [attr.data-testid]="testId() ? testId() + '-toggle' : null"
          [attr.aria-label]="'pickers.openTime' | translate"
          (click)="toggle()"
        >
          <i class="ri-time-line time-field__suffix-icon" aria-hidden="true"></i>
        </button>
        @if (hint()) {
          <mat-hint>{{ hint() }}</mat-hint>
        }
      </mat-form-field>

      <!--
        Rendered here rather than as a <mat-error> inside the field. Material
        only shows subscript errors when the *input* reports errorState, and
        MatInput.ngDoCheck() only recomputes that when the input itself owns an
        NgControl. The control lives on this wrapper (it is the CVA), so the
        inner input never has one and a <mat-error> would stay invisible
        forever. Owning the markup keeps the message and the red outline in
        step.
      -->
      @if (error(); as message) {
        <p class="time-field__error mat-mdc-form-field-error" role="alert" [id]="errorId">
          {{ message | translate }}
        </p>
      }

      <ng-template
        cdkConnectedOverlay
        [cdkConnectedOverlayOrigin]="origin"
        [cdkConnectedOverlayOpen]="panelOpen()"
        [cdkConnectedOverlayHasBackdrop]="true"
        cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
        (backdropClick)="close()"
        (detach)="close()"
      >
        <div
          #panel
          class="time-field__panel mat-elevation-z8"
          role="dialog"
          [attr.aria-label]="'pickers.timeListLabel' | translate"
          [attr.data-testid]="testId() ? testId() + '-panel' : 'time-field-panel'"
          (keydown.escape)="dismissFromPanel($event)"
        >
          <div class="time-field__columns">
            <div class="time-field__column">
              <p class="time-field__column-title">{{ 'pickers.hours' | translate }}</p>
              <ul
                class="time-field__list"
                role="listbox"
                [attr.aria-label]="'pickers.hours' | translate"
              >
                @for (hour of hours; track hour) {
                  <li role="presentation">
                    <button
                      type="button"
                      role="option"
                      class="time-field__option"
                      [class.time-field__option--selected]="parts().hour12 === hour"
                      [attr.aria-selected]="parts().hour12 === hour"
                      [attr.tabindex]="(parts().hour12 ?? hours[0]) === hour ? 0 : -1"
                      [attr.data-testid]="'time-hour-' + hour"
                      (keydown)="navigateOptions($event)"
                      (click)="selectHour(hour)"
                    >
                      {{ pad(hour) }}
                    </button>
                  </li>
                }
              </ul>
            </div>

            <div class="time-field__column">
              <p class="time-field__column-title">{{ 'pickers.minutes' | translate }}</p>
              <ul
                class="time-field__list"
                role="listbox"
                [attr.aria-label]="'pickers.minutes' | translate"
              >
                @for (minute of minutes; track minute) {
                  <li role="presentation">
                    <button
                      type="button"
                      role="option"
                      class="time-field__option"
                      [class.time-field__option--selected]="parts().minute === minute"
                      [attr.aria-selected]="parts().minute === minute"
                      [attr.tabindex]="(parts().minute ?? minutes[0]) === minute ? 0 : -1"
                      [attr.data-testid]="'time-minute-' + minute"
                      (keydown)="navigateOptions($event)"
                      (click)="selectMinute(minute)"
                    >
                      {{ pad(minute) }}
                    </button>
                  </li>
                }
              </ul>
            </div>

            <div class="time-field__column time-field__column--period">
              <p class="time-field__column-title">{{ 'pickers.period' | translate }}</p>
              <ul
                class="time-field__list"
                role="listbox"
                [attr.aria-label]="'pickers.period' | translate"
              >
                @for (period of periods; track period) {
                  <li role="presentation">
                    <button
                      type="button"
                      role="option"
                      class="time-field__option"
                      [class.time-field__option--selected]="parts().period === period"
                      [attr.aria-selected]="parts().period === period"
                      [attr.tabindex]="(parts().period ?? periods[0]) === period ? 0 : -1"
                      [attr.data-testid]="'time-period-' + period"
                      (keydown)="navigateOptions($event)"
                      (click)="selectPeriod(period)"
                    >
                      {{ periodLabel(period) }}
                    </button>
                  </li>
                }
              </ul>
            </div>
          </div>

          <div class="time-field__footer">
            <button mat-button type="button" data-testid="time-now" (click)="selectNow()">
              {{ 'pickers.now' | translate }}
            </button>
            <button mat-button type="button" data-testid="time-clear" (click)="clear()">
              {{ 'pickers.clear' | translate }}
            </button>
          </div>
        </div>
      </ng-template>
    </div>
  `,
  styles: `
    /*
      Tagus styles .tagus-form-group i as a *leading* icon: absolutely
      positioned at left:-38px, outside the field, with a matching RTL rule at
      right:-38px. Our picker icon is a suffix that lives inside the field, so
      it must opt out of that positioning entirely — inheriting it threw the
      icon outside the rounded border (on the left in both directions, because
      the base rule is physical).
    */
    .time-field__suffix-icon {
      position: static;
      inset: auto;
      font-size: var(--cj-text-xl);
      line-height: 1;
    }
    :host,
    .time-field mat-form-field {
      display: block;
      width: 100%;
    }

    /* Tagus and Material both fight over .mat-mdc-form-field-icon-suffix
       padding, so keep the breathing room on the button we own instead. */
    .time-field__input {
      cursor: pointer;
    }

    .time-field__toggle {
      margin-inline-end: 6px;
    }

    .time-field__error {
      margin: 6px 0 0;
      font-size: var(--cj-text-xs);
      color: var(--dangerColor);
    }

    .time-field__panel {
      background: var(--appElevatedSurfaceColor);
      color: var(--appTextColor);
      border-radius: 8px;
      overflow: hidden;
      inline-size: min(330px, calc(100vw - 24px));
      border: 1px solid var(--appBorderColor);
      box-shadow: var(--appCardShadow);
    }

    .time-field__columns {
      display: flex;
      align-items: stretch;
    }

    .time-field__column {
      flex: 1;
      min-width: 0;
      border-inline-end: 1px solid var(--appBorderColor);
    }

    .time-field__column:last-child {
      border-inline-end: 0;
    }

    .time-field__column-title {
      margin: 0;
      padding: 14px 14px 10px;
      font-size: var(--cj-text-xs);
      letter-spacing: 0;
      text-transform: none;
      color: var(--appMutedTextColor);
    }

    .time-field__list {
      list-style: none;
      margin: 0;
      padding: 0 8px 10px;
      /* Sized to show ~5 rows: tall enough to scan, short enough not to leave
         the dead white gap the AM/PM column used to create. */
      height: 246px;
      overflow-y: auto;
      overscroll-behavior: contain;
      /*
        Standard scrollbar properties, not ::-webkit-scrollbar. Chrome ignores
        the legacy pseudo-elements entirely once scrollbar-width or
        scrollbar-color is set, so mixing the two left the default chunky
        scrollbar — arrow buttons and all — in place. currentColor keeps the
        thumb legible in both themes without hardcoding either.
      */
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, currentColor 30%, transparent) transparent;
    }

    /* Only two options — scrolling it would be absurd. */
    .time-field__column--period .time-field__list {
      height: auto;
      max-height: 246px;
      overflow-y: visible;
    }

    .time-field__option {
      display: block;
      width: 100%;
      padding: 10px 12px;
      border: 0;
      border-radius: 8px;
      font-size: var(--cj-text-md);
      background: transparent;
      color: inherit;
      font: inherit;
      font-variant-numeric: tabular-nums;
      text-align: center;
      cursor: pointer;
    }

    .time-field__option:not(.time-field__option--selected):hover,
    .time-field__option:not(.time-field__option--selected):focus-visible {
      background: var(--appBorderColor);
    }

    .time-field__option--selected {
      background: var(--heraBlueColor);
      color: var(--whiteColor);
      font-weight: 500;
    }

    .time-field__footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 12px;
      border-top: 1px solid var(--appBorderColor);
    }
  `,
})
export class TimeFieldComponent implements ControlValueAccessor, ErrorStateMatcher {
  private readonly i18n = inject(I18nService);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private restoringFocus = false;

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly compact = input(false);
  readonly hint = input('');
  readonly error = input<string | null>(null);
  readonly required = input(false);
  readonly appearance = input<'fill' | 'outline'>('fill');
  readonly inputId = input(`app-time-field-${nextTimeFieldId++}`);
  readonly testId = input('');
  /**
   * Overrides the visible label as the accessible name. A host that repeats
   * this field per row (the working-hours editor's "Opens" / "Closes" pairs)
   * uses it to say which row the input belongs to.
   */
  readonly ariaLabel = input<string | null>(null);
  /**
   * Extra `aria-describedby` id(s) from the host — a row-scoped error that
   * belongs to a pair of inputs rather than to this one alone. Joined with
   * the field's own error id when that is shown.
   */
  readonly describedBy = input<string | null>(null);

  /**
   * Own counter, not `nextTimeFieldId`: that one only advances when `inputId`
   * falls back to its default, so every field given an explicit id — which the
   * trading-hours editor does for all fourteen — would otherwise share one
   * error id and collide in the DOM.
   */
  readonly errorId = `app-time-field-error-${nextTimeFieldErrorId++}`;

  readonly describedByIds = computed(() => {
    const ids = [this.describedBy(), this.error() ? this.errorId : null].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : null;
  });

  readonly hours = HOURS_12;
  readonly minutes = MINUTES;
  readonly periods: readonly Period[] = ['AM', 'PM'];

  readonly disabled = signal(false);
  readonly panelOpen = signal(false);

  /** Canonical wire value: `HH:mm`, or `''` when unset. */
  private readonly value = signal('');

  /** What the operator sees — 12-hour, localized period marker. */
  readonly displayValue = computed(() => {
    const parts = this.split(this.value());
    if (!parts) {
      return '';
    }
    return `${this.pad(parts.hour12)}:${this.pad(parts.minute)} ${this.periodLabel(parts.period)}`;
  });

  /** Selected column values; an unset field highlights nothing. */
  readonly parts = computed<Partial<ClockParts>>(() => this.split(this.value()) ?? {});

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.value.set(normalizeClockTime(value));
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

  isErrorState(): boolean {
    return !!this.error();
  }

  pad(value: number): string {
    return String(value).padStart(2, '0');
  }

  periodLabel(period: Period): string {
    return this.i18n.language() === 'ar' ? (period === 'AM' ? 'ص' : 'م') : period;
  }

  open(): void {
    if (!this.disabled() && !this.restoringFocus) {
      this.panelOpen.set(true);
    }
  }

  focusOptions(event: Event): void {
    event.preventDefault();
    this.open();
    requestAnimationFrame(() => {
      this.panel()?.nativeElement.querySelector<HTMLElement>('[role="option"][tabindex="0"]')?.focus();
    });
  }

  navigateOptions(event: Event): void {
    if (!(event instanceof KeyboardEvent) || !(event.currentTarget instanceof HTMLElement)) return;
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;

    const list = event.currentTarget.closest('[role="listbox"]');
    if (!list) return;

    const options = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));
    const focusedIndex = options.indexOf(event.currentTarget);
    if (focusedIndex < 0) return;

    event.preventDefault();
    const targetIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? options.length - 1
          : (focusedIndex + (event.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length;

    const target = options[targetIndex];
    if (!target) return;

    event.currentTarget.tabIndex = -1;
    target.tabIndex = 0;
    target.focus();
  }

  dismissFromPanel(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.closeAndRestoreFocus();
  }

  private closeAndRestoreFocus(): void {
    this.close();
    this.restoringFocus = true;
    this.field()?.nativeElement.focus();
    this.restoringFocus = false;
  }

  close(): void {
    this.panelOpen.set(false);
  }

  toggle(): void {
    this.panelOpen.update((open) => !open);
    if (this.panelOpen()) {
      this.field()?.nativeElement.focus();
    }
  }

  selectHour(hour: number): void {
    const current = this.currentOrDefault();
    this.commit({ ...current, hour12: hour });
  }

  selectMinute(minute: number): void {
    const current = this.currentOrDefault();
    this.commit({ ...current, minute });
  }

  selectPeriod(period: Period): void {
    const current = this.currentOrDefault();
    this.commit({ ...current, period });
  }

  selectNow(): void {
    const now = new Date();
    this.commit(this.fromHours24(now.getHours(), now.getMinutes()));
    this.closeAndRestoreFocus();
  }

  clear(): void {
    this.value.set('');
    this.onChange('');
    this.markTouched();
    this.closeAndRestoreFocus();
  }

  markTouched(): void {
    this.onTouched();
  }

  private commit(parts: ClockParts): void {
    const hours24 = parts.period === 'AM' ? parts.hour12 % 12 : (parts.hour12 % 12) + 12;
    const next = `${this.pad(hours24)}:${this.pad(parts.minute)}`;
    this.value.set(next);
    this.onChange(next);
    this.markTouched();
  }

  /** Picking one column on an empty field needs the other two to mean something. */
  private currentOrDefault(): ClockParts {
    return this.split(this.value()) ?? { hour12: 12, minute: 0, period: 'AM' };
  }

  private split(wire: string): ClockParts | null {
    const normalized = normalizeClockTime(wire);
    if (!normalized) {
      return null;
    }
    const [hoursText, minutesText] = normalized.split(':');
    return this.fromHours24(Number(hoursText), Number(minutesText));
  }

  private fromHours24(hours24: number, minute: number): ClockParts {
    return {
      hour12: hours24 % 12 === 0 ? 12 : hours24 % 12,
      minute,
      period: hours24 < 12 ? 'AM' : 'PM',
    };
  }
}
