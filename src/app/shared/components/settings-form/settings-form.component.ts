import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslatePipe } from '@ngx-translate/core';
import { QuillEditorComponent, QuillModules } from 'ngx-quill';

import { fieldError } from '@shared/forms/form-errors';
import { LaravelValidationErrors, mapLaravelErrorsToForm } from '@shared/forms/form-errors';

export interface SettingsFormEntry {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'file';
  value: string | number | null;
  validation: readonly string[];
  section: string;
  display_name: string;
}

export interface SettingsFormSection {
  key: string;
  label: string;
  panelTitle: string;
  entries: readonly SettingsFormEntry[];
}

export interface SettingsFormLocaleLabels {
  en: string;
  ar: string;
}

const LOCALE_KEY_PATTERN = /_(en|ar)$/;


const RICH_TEXT_FORMATS = [
  'header',
  'bold',
  'italic',
  'underline',
  'strike',
  'blockquote',
  'list',
  'link',
  'clean',
] as const;

const RICH_TEXT_MODULES: QuillModules = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    ['blockquote', 'link'],
    ['clean'],
  ],
};

const LOCALE_FIELD_ORDER = [
  'title',
  'slogan',
  'summary',
  'privacy_policy',
  'cancellation_policy',
  'terms_of_services',
  'privacy_policy_client',
  'cancellation_policy_client',
  'terms_of_services_client',
] as const;

@Component({
  selector: 'app-settings-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTabsModule,
    QuillEditorComponent,
  ],
  templateUrl: './settings-form.component.html',
  styleUrl: './settings-form.component.scss',
})
export class SettingsFormComponent implements OnChanges {
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private initialValues: Record<string, unknown> = {};

  readonly entries = input.required<readonly SettingsFormEntry[]>();
  readonly sectionLabels = input<Record<string, string>>({});
  readonly panelTitles = input<Record<string, string>>({});
  readonly sectionOrder = input<readonly string[]>([]);
  readonly localeLabels = input<SettingsFormLocaleLabels>({ en: 'English', ar: 'Arabic' });
  readonly labels = input<Record<string, string>>({});
  readonly readOnly = input(false);
  readonly submitting = input(false);

  readonly save = output<Record<string, unknown>>();
  readonly dirtyChange = output<boolean>();

  readonly form = new FormGroup({});
  readonly richTextModules = RICH_TEXT_MODULES;
  readonly richTextFormats = [...RICH_TEXT_FORMATS];

  readonly sections = computed<readonly SettingsFormSection[]>(() => {
    const labels = this.sectionLabels();
    const panels = this.panelTitles();
    const order = this.sectionOrder();
    const groups = new Map<string, SettingsFormEntry[]>();

    this.entries().forEach((entry) => {
      const section = groups.get(entry.section) ?? [];
      section.push(entry);
      groups.set(entry.section, section);
    });

    const keys =
      order.length > 0 ? order.filter((key) => groups.has(key)) : [...groups.keys()];

    return keys.map((key) => ({
      key,
      label: labels[key] ?? key,
      panelTitle: panels[key] ?? labels[key] ?? key,
      entries: groups.get(key) ?? [],
    }));
  });

  constructor() {
    this.form.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dirtyChange.emit(this.hasDirtyKeys());
      this.changeDetector.markForCheck();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['entries']) {
      this.rebuildForm();
    }

    if (changes['readOnly']) {
      this.applyDisabledState();
    }
  }

  submit(): void {
    if (this.readOnly()) {
      return;
    }

    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.save.emit(this.dirtyPatch());
  }

  applyValidationErrors(
    errors: LaravelValidationErrors,
    summary = 'validation.invalid',
  ): string | null {
    const mapped = mapLaravelErrorsToForm(this.form, errors, { fallbackMessage: summary });
    this.changeDetector.markForCheck();
    return mapped.unmapped[0] ?? (mapped.mapped.length ? null : summary);
  }

  hasDirtyKeys(): boolean {
    return Object.keys(this.dirtyPatch()).length > 0;
  }

  dirtyPatch(): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    this.entries().forEach((entry) => {
      if (entry.type === 'file') {
        return;
      }

      const control = this.form.get(entry.key);
      if (!control?.dirty) {
        return;
      }

      patch[entry.key] = serializeValue(entry, control.value);
    });
    return patch;
  }

  resetToInitial(): void {
    this.form.reset(this.initialValues);
    this.form.markAsPristine();
    this.dirtyChange.emit(false);
  }

  errorMessage(key: string): string | null {
    const control = this.form.get(key);
    return control ? fieldError(control) : null;
  }

  labelFor(entry: SettingsFormEntry): string {
    return this.labels()[entry.key] ?? entry.display_name;
  }

  localeFieldLabel(entry: SettingsFormEntry): string {
    return this.labelFor(entry)
      .replace(/\s*\(English\)$/i, '')
      .replace(/\s*\(Arabic\)$/i, '')
      .replace(/\s*بالإنجليزية$/u, '')
      .replace(/\s*بالعربية$/u, '')
      .trim();
  }

  fieldLabelDirection(entry: SettingsFormEntry): 'ltr' | 'rtl' {
    const label = this.localeFieldLabel(entry);
    return containsArabicScript(label) ? 'rtl' : 'ltr';
  }

  fieldInputDirection(
    entry: SettingsFormEntry,
    contentLocale?: 'en' | 'ar',
  ): 'ltr' | 'rtl' | 'auto' {
    if (contentLocale === 'ar') {
      return 'rtl';
    }
    if (contentLocale === 'en') {
      return 'ltr';
    }
    return this.textDirection(entry.key);
  }

  controlId(key: string): string {
    return `config-${key}`;
  }

  required(entry: SettingsFormEntry): boolean {
    return entry.validation.includes('required');
  }

  booleanValue(key: string): boolean {
    return this.form.get(key)?.value === true;
  }

  hasLocaleEntries(entries: readonly SettingsFormEntry[]): boolean {
    return entries.some(isLocaleEntry);
  }

  localeEntries(
    entries: readonly SettingsFormEntry[],
    locale: 'en' | 'ar',
  ): readonly SettingsFormEntry[] {
    return sortLocaleEntries(entries.filter((entry) => localeCode(entry.key) === locale));
  }

  standaloneEntries(entries: readonly SettingsFormEntry[]): readonly SettingsFormEntry[] {
    return entries.filter((entry) => !isLocaleEntry(entry));
  }

  localeInvalid(entries: readonly SettingsFormEntry[], locale: 'en' | 'ar'): boolean {
    return this.localeEntries(entries, locale).some((entry) => {
      const control = this.form.get(entry.key);
      return Boolean(control?.invalid && control.touched);
    });
  }

  richTextControl(entry: SettingsFormEntry): boolean {
    return isRichTextEntry(entry);
  }

  richTextPlaceholder(entry: SettingsFormEntry): string {
    return `settingsForm.editor.${entry.key.endsWith('_ar') ? 'placeholderAr' : 'placeholder'}`;
  }

  largeControl(entry: SettingsFormEntry): boolean {
    return (
      this.richTextControl(entry) || entry.key.startsWith('summary_') || entry.key === 'map_iframe'
    );
  }

  textDirection(key: string): 'ltr' | 'rtl' | 'auto' {
    if (key.endsWith('_ar')) {
      return 'rtl';
    }
    if (
      key.endsWith('_en') ||
      key.includes('url') ||
      key.includes('link') ||
      key.includes('phone') ||
      key.includes('api_key') ||
      key.includes('latitude') ||
      key.includes('longitude')
    ) {
      return 'ltr';
    }
    return 'auto';
  }

  selectOptions(entry: SettingsFormEntry): readonly { label: string; value: string }[] | null {
    const inRule = entry.validation.find((rule) => rule.startsWith('in:'));
    if (!inRule || entry.type !== 'string') {
      return null;
    }

    return inRule
      .slice(3)
      .split(',')
      .map((value) => ({ value, label: value }));
  }

  private rebuildForm(): void {
    Object.keys(this.form.controls).forEach((key) => this.form.removeControl(key));
    this.initialValues = {};

    this.entries().forEach((entry) => {
      const value = controlValue(entry);
      this.initialValues[entry.key] = value;
      this.form.addControl(
        entry.key,
        new FormControl(value, validatorsFromRules(entry.validation, entry.type)),
      );
    });

    this.form.markAsPristine();
    this.applyDisabledState();
    this.dirtyChange.emit(false);
  }

  private applyDisabledState(): void {
    if (this.readOnly()) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
      this.entries()
        .filter((entry) => entry.type === 'file')
        .forEach((entry) => this.form.get(entry.key)?.disable({ emitEvent: false }));
    }
  }
}

function isRichTextEntry(entry: SettingsFormEntry): boolean {
  return entry.key.includes('policy') || entry.key.includes('terms_of_services');
}

function isLocaleEntry(entry: SettingsFormEntry): boolean {
  return entry.type === 'string' && LOCALE_KEY_PATTERN.test(entry.key);
}

function localeCode(key: string): 'en' | 'ar' | null {
  const match = key.match(/_(en|ar)$/);
  return match ? (match[1] as 'en' | 'ar') : null;
}

function localeBaseKey(key: string): string {
  return key.replace(/_(en|ar)$/, '');
}

function sortLocaleEntries(entries: readonly SettingsFormEntry[]): SettingsFormEntry[] {
  return [...entries].sort((left, right) => {
    const leftBase = localeBaseKey(left.key);
    const rightBase = localeBaseKey(right.key);
    const leftIndex = LOCALE_FIELD_ORDER.indexOf(leftBase as (typeof LOCALE_FIELD_ORDER)[number]);
    const rightIndex = LOCALE_FIELD_ORDER.indexOf(rightBase as (typeof LOCALE_FIELD_ORDER)[number]);

    if (leftIndex !== -1 || rightIndex !== -1) {
      return (leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex) -
        (rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex);
    }

    return leftBase.localeCompare(rightBase);
  });
}

function controlValue(entry: SettingsFormEntry): string | number | boolean | null {
  if (entry.type === 'boolean') {
    return entry.value === 1 || entry.value === '1';
  }

  return entry.value ?? '';
}

function serializeValue(entry: SettingsFormEntry, value: unknown): unknown {
  if (entry.type === 'boolean') {
    return value ? 1 : 0;
  }

  if (entry.type === 'number') {
    return value === '' || value === null || value === undefined ? null : Number(value);
  }

  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Laravel's `min`/`max` are polymorphic: on a numeric attribute they bound the
 * *value*, on a string they bound the *length*. Mapping both to one Angular
 * validator would reject valid input on one of the two — `min:1` on
 * `auth_user_otp_ttl_minutes` (numeric) means "at least 1", not "at least one
 * character". So the entry's declared type picks the validator.
 */
function validatorsFromRules(
  rules: readonly string[],
  type: SettingsFormEntry['type'],
): ValidatorFn[] {
  const numeric = type === 'number' || rules.includes('numeric') || rules.includes('integer');
  const validators: ValidatorFn[] = [];
  rules.forEach((rule) => {
    if (rule === 'required') {
      validators.push(Validators.required);
    } else if (rule === 'email') {
      validators.push(Validators.email);
    } else if (rule === 'url') {
      validators.push(urlValidator);
    } else if (rule === 'numeric' || rule === 'integer') {
      validators.push(numberValidator);
    } else if (rule.startsWith('min:')) {
      const min = Number(rule.slice(4));
      if (Number.isFinite(min)) {
        validators.push(numeric ? Validators.min(min) : Validators.minLength(min));
      }
    } else if (rule.startsWith('max:')) {
      const max = Number(rule.slice(4));
      if (Number.isFinite(max)) {
        validators.push(numeric ? Validators.max(max) : Validators.maxLength(max));
      }
    } else if (rule.startsWith('in:') && rule !== 'in:1,0') {
      const allowed = rule.slice(3).split(',');
      validators.push((control) =>
        control.value === null || control.value === '' || allowed.includes(String(control.value))
          ? null
          : { pattern: true },
      );
    }
  });
  return validators;
}

const numberValidator: ValidatorFn = (control: AbstractControl) => {
  if (control.value === null || control.value === '') {
    return null;
  }
  return Number.isFinite(Number(control.value)) ? null : { pattern: true };
};

const urlValidator: ValidatorFn = (control: AbstractControl) => {
  const value = String(control.value ?? '').trim();
  if (!value) {
    return null;
  }
  try {
    new URL(value);
    return null;
  } catch {
    return { pattern: true };
  }
};

function containsArabicScript(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}
