import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { I18nService } from '@core/i18n/i18n.service';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DateTimeFieldComponent } from './date-time-field.component';

@Component({
  imports: [DateTimeFieldComponent, ReactiveFormsModule],
  template: `
    <app-date-time-field label="Starts at" inputId="starts-at" [formControl]="control" />
  `,
})
class DateTimeFieldHost {
  readonly control = new FormControl('2026-08-31T14:35', { nonNullable: true });
}

describe('DateTimeFieldComponent', () => {
  it('restores local values, rejects a partial pair and clears both fields together', async () => {
    TestBed.configureTestingModule({
      imports: [DateTimeFieldHost],
      providers: [provideNoopAnimations(), provideTranslateStub(), { provide: I18nService, useValue: { language: () => 'en', catalogueVersion: () => 0, instant: (key: string) => key } }],
    });
    const fixture = TestBed.createComponent(DateTimeFieldHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const control = fixture.componentInstance.control;
    const date = root.querySelector<HTMLInputElement>('#starts-at');
    const time = root.querySelector<HTMLInputElement>('#starts-at-time');
    const timePicker = fixture.debugElement.query(By.directive(TimeFieldComponent))
      .componentInstance as TimeFieldComponent;

    expect(date?.value).toBe('8/31/2026');
    expect(time?.value).toBe('02:35 PM');

    timePicker.clear();
    fixture.detectChanges();
    expect(control.hasError('dateTimeIncomplete')).toBe(true);
    expect(control.value).toBe('');

    timePicker.selectHour(3);
    timePicker.selectMinute(5);
    timePicker.selectPeriod('PM');
    fixture.detectChanges();
    expect(control.value).toBe('2026-08-31T15:05');
    expect(control.valid).toBe(true);

    root.querySelector<HTMLButtonElement>('.date-time-field__clear')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(control.value).toBe('');
    expect(control.valid).toBe(true);
    expect(date?.value).toBe('');
    expect(time?.value).toBe('');
  });
});
