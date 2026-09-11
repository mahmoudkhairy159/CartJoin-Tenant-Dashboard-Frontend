import { FormControl, FormGroup } from '@angular/forms';

import { dateRangeValidator } from './date-range.validator';

describe('dateRangeValidator', () => {
  it('rejects an end before the start while allowing equal banner boundaries', () => {
    const form = schedule('2026-09-10T10:00', '2026-09-10T09:59');
    form.addValidators(dateRangeValidator('starts_at', 'ends_at', { allowEqual: true }));
    form.updateValueAndValidity();

    expect(form.hasError('dateRange')).toBe(true);

    form.controls.ends_at.setValue('2026-09-10T10:00');
    expect(form.hasError('dateRange')).toBe(false);
  });

  it('requires a flash-sale end to be strictly after its start', () => {
    const form = schedule('2026-09-10T10:00', '2026-09-10T10:00');
    form.addValidators(dateRangeValidator('starts_at', 'ends_at'));
    form.updateValueAndValidity();

    expect(form.hasError('dateRange')).toBe(true);

    form.controls.ends_at.setValue('2026-09-10T10:01');
    expect(form.hasError('dateRange')).toBe(false);
  });

  it('accepts open-ended schedules', () => {
    const form = schedule('2026-09-10T10:00', '');
    form.addValidators(dateRangeValidator('starts_at', 'ends_at'));
    form.updateValueAndValidity();

    expect(form.valid).toBe(true);
  });
});

function schedule(startsAt: string, endsAt: string) {
  return new FormGroup({
    starts_at: new FormControl(startsAt, { nonNullable: true }),
    ends_at: new FormControl(endsAt, { nonNullable: true }),
  });
}
