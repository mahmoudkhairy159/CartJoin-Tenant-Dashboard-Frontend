import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { WorkingHoursEditorComponent } from './working-hours-editor.component';

describe('WorkingHoursEditorComponent', () => {
  let fixture: ComponentFixture<WorkingHoursEditorComponent>;
  let component: WorkingHoursEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkingHoursEditorComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkingHoursEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders all seven days from the generated WeekDay enum with i18n day names (FR-034)', () => {
    const rendered = text();

    expect(WeekDayValues).toHaveLength(7);
    for (const day of WeekDayValues) {
      expect(rendered).toContain(`workingHoursEditor.days.${day}`);
      expect(query(`[data-testid="working-day-${day}"]`)).not.toBeNull();
    }
  });

  it('uses a seven-day closed week when no stored hours are supplied', () => {
    const days = component.toWorkingDays();
    expect(days).toHaveLength(7);
    for (const day of days) {
      expect(day.is_open).toBe(0);
      expect(day.slots).toEqual([]);
    }
    expect(component.isValid()).toBe(true);
  });

  it('blocks save when an open day has no slots (B-002)', () => {
    openDay(WeekDay.Monday);
    removeSlot(WeekDay.Monday, 0);

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.slotRequired');
  });

  it('blocks a range whose start is not before its end', () => {
    openDay(WeekDay.Tuesday);
    typeSlot(WeekDay.Tuesday, 0, '17:00', '09:00');

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.rangeInvalid');
  });

  it('blocks two ranges on the same day that overlap', () => {
    openDay(WeekDay.Friday);
    typeSlot(WeekDay.Friday, 0, '09:00', '12:00');
    addSlot(WeekDay.Friday);
    typeSlot(WeekDay.Friday, 1, '11:00', '14:00');

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.rangeOverlap');
  });

  it('accepts two ranges on the same day that do not overlap', () => {
    openDay(WeekDay.Saturday);
    typeSlot(WeekDay.Saturday, 0, '09:00', '12:00');
    addSlot(WeekDay.Saturday);
    typeSlot(WeekDay.Saturday, 1, '13:00', '17:00');

    expect(component.isValid()).toBe(true);
  });

  it('clears and hides slots when a day is marked closed', () => {
    openDay(WeekDay.Wednesday);
    typeSlot(WeekDay.Wednesday, 0, '09:00', '17:00');
    expect(slotInputs(WeekDay.Wednesday)).toHaveLength(2);

    closeDay(WeekDay.Wednesday);

    expect(query(`[data-testid="working-day-${WeekDay.Wednesday}-slots"]`)).toBeNull();
    expect(component.toWorkingDays().find((day) => day.day === WeekDay.Wednesday)?.slots).toEqual(
      [],
    );
    expect(component.isValid()).toBe(true);
  });

  it('emits times as HH:mm with no seconds', () => {
    openDay(WeekDay.Thursday);
    typeSlot(WeekDay.Thursday, 0, '09:00:00', '17:30:00');

    const thursday = component.toWorkingDays().find((day) => day.day === WeekDay.Thursday);
    expect(thursday?.slots[0]).toEqual({ from: '09:00', to: '17:30' });
    expect(component.isValid()).toBe(true);
  });

  it('gives every time input an accessible name and links the day error to it', () => {
    openDay(WeekDay.Tuesday);
    typeSlot(WeekDay.Tuesday, 0, '17:00', '09:00');

    const from = slotInputs(WeekDay.Tuesday)[0] as HTMLInputElement;
    const label = fixture.nativeElement.querySelector(
      `label[for="${from.id}"]`,
    ) as HTMLLabelElement | null;

    expect(from.id).not.toBe('');
    expect(label).not.toBeNull();
    expect(from.getAttribute('aria-invalid')).toBe('true');

    /*
     * The message is rendered by app-time-field itself, not as a <mat-error>.
     * mat-form-field only shows subscript errors when the *input* reports
     * errorState, and MatInput.ngDoCheck() only recomputes that when the input
     * owns an NgControl. Here the control lives on the app-time-field wrapper
     * (it is the ControlValueAccessor), so the inner input never has one and a
     * <mat-error> would stay invisible no matter what. Same assertion, real
     * element: the operator must see the reason, and it must be announced.
     */
    const fieldError = query('.time-field__error');
    expect(fieldError).not.toBeNull();
    expect(fieldError?.getAttribute('role')).toBe('alert');
    // Both the day-scoped live region and the field's own message describe
    // the input, day first; the day region is only referenced while it exists.
    const dayErrorId = component.dayErrorId(WeekDay.Tuesday);
    expect(query(`[id="${dayErrorId}"]`)).not.toBeNull();
    expect(from.getAttribute('aria-describedby')?.split(' ')).toEqual([dayErrorId, fieldError?.id]);

    typeSlot(WeekDay.Tuesday, 0, '09:00', '17:00');
    expect(query(`[id="${dayErrorId}"]`)).toBeNull();
    expect(from.getAttribute('aria-describedby')).toBeNull();
  });

  it('names each time input and the day toggle after the day, not just "Opens"/"Closes"', () => {
    openDay(WeekDay.Monday);

    const [from, to] = slotInputs(WeekDay.Monday);
    expect(from?.getAttribute('aria-label')).toBe('workingHoursEditor.startFor');
    expect(to?.getAttribute('aria-label')).toBe('workingHoursEditor.endFor');

    const toggleInput = query(
      `[data-testid="working-day-${WeekDay.Monday}-toggle"] button, [data-testid="working-day-${WeekDay.Monday}-toggle"] input`,
    );
    expect(toggleInput?.getAttribute('aria-label')).toBe('workingHoursEditor.toggleFor');
  });

  // --- helpers: drive the DOM the way an operator does, so the rendered
  // --- state and the error wiring are both under test.

  // `setDayOpen` is the same method the slide toggle's (change) binding calls,
  // so this drives production code rather than Material's internals.
  function openDay(day: WeekDay): void {
    component.setDayOpen(day, true);
    fixture.detectChanges();
  }

  function closeDay(day: WeekDay): void {
    component.setDayOpen(day, false);
    fixture.detectChanges();
  }

  function addSlot(day: WeekDay): void {
    click(`[data-testid="working-day-${day}-add"]`);
  }

  function removeSlot(day: WeekDay, index: number): void {
    click(`[data-testid="working-day-${day}-remove-${index}"]`);
  }

  /*
   * The time inputs are read-only — app-time-field is panel-driven, so an
   * operator can no longer type into them and dispatching an `input` event
   * would assert against a path that does not exist. Writing the slot's
   * FormControls is the same thing the ControlValueAccessor does when a value
   * is picked, so this still drives production wiring: the editor's
   * valueChanges subscription is what recomputes validity and re-renders.
   */
  function typeSlot(day: WeekDay, index: number, from: string, to: string): void {
    const slots = component.days.controls.find((group) => group.controls.day.value === day)!
      .controls.slots;
    slots.at(index).controls.from.setValue(from);
    slots.at(index).controls.to.setValue(to);
    fixture.detectChanges();
  }

  function slotInputs(day: WeekDay): HTMLInputElement[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll(`[data-testid="working-day-${day}-slots"] input`),
    );
  }

  function click(selector: string): void {
    (query(selector) as HTMLElement).click();
    fixture.detectChanges();
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
