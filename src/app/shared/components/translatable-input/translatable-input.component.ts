import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  DoCheck,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslatePipe } from '@ngx-translate/core';

import { fieldError } from '@shared/forms/form-errors';

let nextTranslatableInputId = 0;

export interface TranslatableLocale {
  code: string;
  label: string;
  dir?: 'ltr' | 'rtl';
}

export interface TranslatableInputField {
  controlName: string;
  label: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
}

@Component({
  selector: 'app-translatable-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatFormFieldModule, MatInputModule, MatTabsModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <div class="translatable-input" [formGroup]="form()">
      <mat-tab-group
        class="translatable-input__tabs"
        mat-stretch-tabs="false"
        mat-align-tabs="start"
        animationDuration="0ms"
        [selectedIndex]="selectedIndex()"
        (selectedIndexChange)="selectedIndex.set($event)"
      >
        @for (locale of locales(); track locale.code) {
          <mat-tab>
            <!--
              A custom label so an invalid locale can flag itself. Without it a
              required Arabic field fails silently while the English tab is
              open: the form refuses to submit and nothing on screen says why.
            -->
            <ng-template mat-tab-label>
              <span class="translatable-input__tab-label">
                {{ locale.label }}
                @if (localeInvalid(locale.code)) {
                  <i
                    class="ri-error-warning-fill translatable-input__tab-flag"
                    [attr.aria-label]="'validation.invalid' | translate"
                  ></i>
                }
              </span>
            </ng-template>

            <div class="translatable-input__panel" [formGroupName]="locale.code">
              @for (field of fields(); track field.controlName) {
                <div class="tagus-form-group without-icon">
                  <label
                    class="d-block mb-12 fw-medium gray-color"
                    [attr.for]="fieldId(locale.code, field.controlName)"
                  >
                    {{ field.label }}
                    @if (field.required) {
                      <span>*</span>
                    }
                  </label>
                  <mat-form-field appearance="fill" subscriptSizing="dynamic">
                    @if (field.multiline) {
                      <textarea
                        matInput
                        [id]="fieldId(locale.code, field.controlName)"
                        [formControlName]="field.controlName"
                        [required]="field.required ?? false"
                        [rows]="field.rows ?? 4"
                        [attr.dir]="locale.dir ?? 'auto'"
                        [aria-describedby]="describedBy(locale.code, field.controlName)"
                      ></textarea>
                    } @else {
                      <input
                        matInput
                        type="text"
                        [id]="fieldId(locale.code, field.controlName)"
                        [formControlName]="field.controlName"
                        [required]="field.required ?? false"
                        [attr.dir]="locale.dir ?? 'auto'"
                        [aria-describedby]="describedBy(locale.code, field.controlName)"
                      />
                    }

                    <!--
                      MatInput owns the aria-invalid / aria-describedby host
                      bindings, so the ids go in through its aria-describedby
                      *input* and it merges them with the ones it manages.
                    -->
                    @if (errorMessage(locale.code, field.controlName); as message) {
                      <mat-error [id]="errorId(locale.code, field.controlName)">
                        {{ message | translate }}
                      </mat-error>
                    }
                  </mat-form-field>
                </div>
              }
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    </div>
  `,
  styles: `
    .translatable-input {
      display: block;
    }

    /* Matches the tab treatment in settings-form so every tabbed surface in
       the dashboard reads the same. */
    .translatable-input__tabs ::ng-deep .mat-mdc-tab-header {
      border-bottom: 1px solid var(--appBorderColor);
    }

    .translatable-input__tabs ::ng-deep .mat-mdc-tab {
      min-width: auto;
      padding: 0 var(--appSpace4);
    }

    .translatable-input__tabs ::ng-deep .mdc-tab__text-label {
      color: var(--paragraphColor);
      font-weight: 500;
    }

    .translatable-input__tabs ::ng-deep .mdc-tab--active .mdc-tab__text-label {
      color: var(--blackColor);
    }

    .translatable-input__tabs ::ng-deep .mdc-tab-indicator__content--underline {
      border-color: var(--blackColor);
      border-width: 2px;
    }

    .translatable-input__tab-label {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
    }

    .translatable-input__tab-flag {
      color: var(--dangerColor);
      font-size: var(--cj-text-md);
      line-height: 1;
    }

    /* Frames the locale's fields as one unit, so a bilingual group does not
       float loose among the plain form rows beside it. */
    .translatable-input__panel {
      display: grid;
      gap: var(--appSpace4);
      padding: var(--appSpace4);
      border: 1px solid var(--appBorderColor);
      border-block-start: 0;
      border-end-start-radius: 8px;
      border-end-end-radius: 8px;
      background-color: var(--appSurfaceColor);
    }

    .translatable-input__panel .tagus-form-group {
      margin: 0;
    }

    .translatable-input__panel mat-form-field {
      width: 100%;
    }

    :host-context(body.dark-theme) .translatable-input__panel {
      background-color: var(--appElevatedSurfaceColor);
      border-color: var(--appBorderColor);
    }

    :host-context(body.dark-theme) .translatable-input__tabs ::ng-deep .mat-mdc-tab-header {
      border-color: var(--appBorderColor);
    }

    :host-context(body.dark-theme)
      .translatable-input__tabs
      ::ng-deep
      .mdc-tab--active
      .mdc-tab__text-label {
      color: var(--appHeadingColor);
    }

    :host-context(body.dark-theme)
      .translatable-input__tabs
      ::ng-deep
      .mdc-tab-indicator__content--underline {
      border-color: var(--appHeadingColor);
    }
  `,
})
export class TranslatableInputComponent implements OnInit, DoCheck {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = input.required<FormGroup>();
  readonly locales = input.required<readonly TranslatableLocale[]>();
  readonly fields = input.required<readonly TranslatableInputField[]>();

  /**
   * Which locale is on screen. Owned here rather than left to the tab group so
   * an invalid locale can bring itself forward.
   */
  readonly selectedIndex = signal(0);

  /** Unique per instance so two groups on one page cannot share an id. */
  private readonly instanceId = nextTranslatableInputId++;

  ngOnInit(): void {
    this.watchControlState();
  }

  /**
   * Bring the first locale that needs attention forward.
   *
   * A Material tab body does not exist until its tab is selected, so a
   * required Arabic field left empty is not merely off screen — it has no
   * element, cannot be focused, and cannot show its error. The reader saw a
   * form that refused to submit with every visible field filled in.
   *
   * Only a locale that is invalid *and touched* counts, which in practice
   * means a failed submit (`markAllAsTouched`) or a field the reader has
   * already visited. The switch is skipped while the locale on screen has its
   * own problem, so a reader fixing English is never pulled away mid-edit.
   */
  ngDoCheck(): void {
    const locales = this.locales();
    const current = locales[this.selectedIndex()];

    if (current !== undefined && this.localeInvalid(current.code)) {
      return;
    }

    const firstInvalid = locales.findIndex((locale) => this.localeInvalid(locale.code));

    if (firstInvalid !== -1 && firstInvalid !== this.selectedIndex()) {
      this.selectedIndex.set(firstInvalid);
    }
  }

  fieldId(locale: string, controlName: string): string {
    return `translatable-${this.instanceId}-${locale}-${controlName}`;
  }

  errorId(locale: string, controlName: string): string {
    return `${this.fieldId(locale, controlName)}-error`;
  }

  /** The error id only while the error is on screen — a dangling reference is worse than none. */
  describedBy(locale: string, controlName: string): string {
    return this.errorMessage(locale, controlName) ? this.errorId(locale, controlName) : '';
  }

  errorMessage(locale: string, controlName: string): string | null {
    const control = this.form().get(`${locale}.${controlName}`);
    return control ? fieldError(control) : null;
  }

  /**
   * Whether this locale has a field the user should look at. Gated on
   * `touched` so a pristine create form does not open covered in warnings —
   * `focusFirstInvalidControl` marks everything touched on a failed submit,
   * which is exactly when the flag needs to appear.
   */
  localeInvalid(locale: string): boolean {
    return this.fields().some((field) => {
      const control = this.form().get(`${locale}.${field.controlName}`);
      return Boolean(control?.invalid && control.touched);
    });
  }

  private watchControlState(): void {
    const form = this.form();

    this.locales().forEach((locale) => {
      this.fields().forEach((field) => {
        form
          .get(`${locale.code}.${field.controlName}`)
          ?.events.pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe(() => this.changeDetector.markForCheck());
      });
    });
  }
}
