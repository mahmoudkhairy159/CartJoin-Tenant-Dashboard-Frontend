import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { TranslatableInputComponent } from './translatable-input.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, TranslatableInputComponent],
  template: `
    <app-translatable-input
      [form]="form"
      [locales]="locales"
      [fields]="fields"
    />
  `,
})
class TranslatableInputHostComponent {
  readonly form = createTranslatableForm();
  readonly locales = [
    { code: 'en', label: 'English' },
    { code: 'ar', label: 'Arabic' },
  ];
  readonly fields = [
    { controlName: 'name', label: 'Name', required: true },
    { controlName: 'description', label: 'Description', multiline: true },
  ];
}

describe('TranslatableInputComponent', () => {
  let fixture: ComponentFixture<TranslatableInputComponent>;
  let form: FormGroup;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, TranslatableInputComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    form = new FormGroup({
      en: createLocaleForm(),
      ar: createLocaleForm(),
    });

    fixture = TestBed.createComponent(TranslatableInputComponent);
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('locales', [
      { code: 'en', label: 'English' },
      { code: 'ar', label: 'Arabic' },
    ]);
    fixture.componentRef.setInput('fields', [
      { controlName: 'name', label: 'Name', required: true },
      { controlName: 'description', label: 'Description', multiline: true },
    ]);
    fixture.detectChanges();
  });

  it('binds native nested per-locale form controls', () => {
    form.get('en.name')?.setValue('Catalog Manager');
    fixture.detectChanges();

    // `formControlName` is a property binding here, so it leaves no DOM attribute to select on.
    // `matInput` is a static attribute, so it is the reliable anchor for the active tab's input.
    const firstInput = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;

    expect(form.get('en.name')?.value).toBe('Catalog Manager');
    expect(firstInput.value).toBe('Catalog Manager');
    expect(form.get('ar.name')).toBeTruthy();
  });

  it('displays errors for the affected locale control only', () => {
    form.get('en.name')?.setErrors({ api: 'English name already exists' });
    form.get('en.name')?.markAsTouched();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('English name already exists');
    expect(text).not.toContain('Arabic name already exists');
  });

  it('renders a required error when a nested control is touched from outside the component', () => {
    const hostFixture = TestBed.createComponent(TranslatableInputHostComponent);
    hostFixture.detectChanges();

    hostFixture.componentInstance.form.get('en.name')?.markAsTouched();
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.textContent).toContain('validation.required');
  });
});

function createTranslatableForm(): FormGroup {
  return new FormGroup({
    en: createLocaleForm(),
    ar: createLocaleForm(),
  });
}

function createLocaleForm(): FormGroup {
  return new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl<string | null>(null),
  });
}
