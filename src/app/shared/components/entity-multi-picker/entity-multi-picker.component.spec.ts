import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { EntitySelectSource } from '../entity-select/entity-select.component';
import { EntityMultiPickerComponent } from './entity-multi-picker.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, EntityMultiPickerComponent],
  template: `
    <app-entity-multi-picker
      [formControl]="control"
      label="Categories"
      placeholder="Search categories"
      hint="Pick at least one"
      [source]="source"
      [labels]="labels()"
    />
  `,
})
class MultiPickerHostComponent {
  readonly control = new FormControl<number[]>([], {
    nonNullable: true,
    validators: [Validators.required],
  });
  readonly labels = signal<Readonly<Record<number, string>>>({});
  readonly source: EntitySelectSource = () => of(undefined);
}

describe('EntityMultiPickerComponent', () => {
  let fixture: ComponentFixture<MultiPickerHostComponent>;
  let host: MultiPickerHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MultiPickerHostComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(MultiPickerHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('applies labels arriving after the selected ids and preserves them through form writes', () => {
    host.control.setValue([17]);
    fixture.detectChanges();
    host.labels.set({ 17: 'Furniture' });
    fixture.detectChanges();
    expect(query('.entity-multi-picker__chips')?.textContent).toContain('Furniture');
    expect(query('.entity-multi-picker__chips')?.textContent).not.toContain('#17');
    host.control.setValue([17]);
    fixture.detectChanges();
    expect(query('.entity-multi-picker__chips')?.textContent).toContain('Furniture');
    expect(host.control.value).toEqual([17]);
    expect(host.control.dirty).toBe(false);
  });

  it('describes the search input by the hint, and by the error only once touched and invalid', () => {
    const picker = pickerInstance();
    const input = searchInput();

    expect(query(`[id="${picker.hintId}"]`)?.textContent).toContain('Pick at least one');
    expect(input.getAttribute('aria-describedby')).toBe(picker.hintId);
    expect(query(`[id="${picker.errorId}"]`)).toBeNull();
    // MatInput writes its own aria-invalid="false" while clean; only 'true' matters here.
    expect(input.getAttribute('aria-invalid')).not.toBe('true');

    host.control.markAsTouched();
    fixture.detectChanges();

    const error = query(`[id="${picker.errorId}"]`);
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent).toContain('validation.required');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toEqual([
      picker.hintId,
      picker.errorId,
    ]);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('clears the error and its reference once a value is picked', () => {
    const picker = pickerInstance();
    host.control.markAsTouched();
    fixture.detectChanges();
    expect(query(`[id="${picker.errorId}"]`)).not.toBeNull();

    picker.onSelected({ id: 1, name: 'Shoes' });
    fixture.detectChanges();

    expect(host.control.value).toEqual([1]);
    expect(query(`[id="${picker.errorId}"]`)).toBeNull();
    expect(searchInput().getAttribute('aria-describedby')).toBe(picker.hintId);
  });

  function pickerInstance(): EntityMultiPickerComponent {
    return fixture.debugElement.query(By.directive(EntityMultiPickerComponent)).componentInstance;
  }

  function searchInput(): HTMLInputElement {
    return query('input[matInput]') as HTMLInputElement;
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});
