import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { WorkingDay, WorkingHour } from '@domain/models/working-hours.model';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';
import { normalizeClockTime as normalizeTime } from '@shared/utils/clock-time';

type DayError = 'slotRequired' | 'rangeInvalid' | 'rangeOverlap';

let nextEditorId = 0;

/** Used only when a tenant has nothing to learn a default from. */
const FALLBACK_SLOT = { from: '09:00', to: '17:00' } as const;

interface SlotControls {
  from: FormControl<string>;
  to: FormControl<string>;
}

interface DayControls {
  day: FormControl<WeekDay>;
  is_open: FormControl<boolean>;
  slots: FormArray<FormGroup<SlotControls>>;
}

interface SlotRange {
  from: string;
  to: string;
}

/**
 * Seven-day trading-hours control. Owns validation only — the host page
 * submits via TenantsApiService. Stored days are normalized into enum order;
 * missing days remain closed so the replace-all payload always has seven rows.
 */
@Component({
  selector: 'app-working-hours-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatExpansionModule,
    MatSlideToggleModule,
    TimeFieldComponent,
  ],
  template: `
    <mat-accordion multi class="working-hours-editor">
      @for (dayView of daysView(); track dayView.day) {
        @let day = dayView.day;
        @let dayError = dayErrors()[day];
        <mat-expansion-panel [attr.data-testid]="'working-day-' + day" [expanded]="dayView.isOpen">
          <mat-expansion-panel-header>
            <mat-panel-title>
              {{ 'workingHoursEditor.days.' + day | translate }}
            </mat-panel-title>
            <mat-panel-description class="working-hours-editor__description">
              <!-- A collapsed panel still has to say what that day does, and
                   whether it is the one holding the form back. -->
              <span
                class="working-hours-editor__summary"
                [class.working-hours-editor__summary--invalid]="!!dayError"
                [attr.data-testid]="'working-day-' + day + '-summary'"
              >
                @if (dayError) {
                  <i class="ri-error-warning-line" aria-hidden="true"></i>
                  {{ 'workingHoursEditor.' + dayError | translate }}
                } @else {
                  {{ dayView.summary }}
                }
              </span>
              <mat-slide-toggle
                [checked]="dayView.isOpen"
                [aria-label]="
                  'workingHoursEditor.toggleFor'
                    | translate: { day: 'workingHoursEditor.days.' + day | translate }
                "
                [attr.data-testid]="'working-day-' + day + '-toggle'"
                (click)="$event.stopPropagation()"
                (change)="setDayOpen(day, $event.checked)"
              >
                {{
                  (dayView.isOpen ? 'workingHoursEditor.open' : 'workingHoursEditor.closed')
                    | translate
                }}
              </mat-slide-toggle>
            </mat-panel-description>
          </mat-expansion-panel-header>

          @if (dayView.isOpen) {
            <div
              [attr.data-testid]="'working-day-' + day + '-slots'"
              class="working-hours-editor__slots"
            >
              @for (slot of dayView.slots; track $index; let index = $index) {
                <div class="working-hours-editor__slot row">
                  <div class="col-md-5">
                    <!-- A range error belongs to the pair, so both bounds are
                         marked invalid and both name the reason. -->
                    <app-time-field
                      [formControl]="slot.controls.from"
                      [label]="'workingHoursEditor.start' | translate"
                      [ariaLabel]="
                        'workingHoursEditor.startFor'
                          | translate
                            : {
                                day: 'workingHoursEditor.days.' + day | translate,
                                index: index + 1,
                              }
                      "
                      [inputId]="slotFieldId(day, index, 'from')"
                      [testId]="'working-day-' + day + '-from-' + index"
                      [error]="dayError ? 'workingHoursEditor.' + dayError : null"
                      [describedBy]="dayError ? dayErrorId(day) : null"
                    />
                  </div>
                  <div class="col-md-5">
                    <app-time-field
                      [formControl]="slot.controls.to"
                      [label]="'workingHoursEditor.end' | translate"
                      [ariaLabel]="
                        'workingHoursEditor.endFor'
                          | translate
                            : {
                                day: 'workingHoursEditor.days.' + day | translate,
                                index: index + 1,
                              }
                      "
                      [inputId]="slotFieldId(day, index, 'to')"
                      [testId]="'working-day-' + day + '-to-' + index"
                      [error]="dayError ? 'workingHoursEditor.' + dayError : null"
                      [describedBy]="dayError ? dayErrorId(day) : null"
                    />
                  </div>
                  <div class="col-md-2 d-flex align-items-end mb-25">
                    <button
                      mat-button
                      type="button"
                      class="text-danger"
                      [attr.data-testid]="'working-day-' + day + '-remove-' + index"
                      [attr.aria-label]="
                        'workingHoursEditor.removeSlotFor'
                          | translate
                            : {
                                day: 'workingHoursEditor.days.' + day | translate,
                                index: index + 1,
                              }
                      "
                      (click)="removeSlot(day, index)"
                    >
                      {{ 'workingHoursEditor.removeSlot' | translate }}
                    </button>
                  </div>
                </div>
              }

              <!-- Sighted users get this twice already — under each bound, and
                   in the panel header when collapsed. This is the single
                   day-scoped live region for screen readers. -->
              @if (dayError) {
                <p
                  class="cdk-visually-hidden"
                  role="alert"
                  [id]="dayErrorId(day)"
                  [attr.data-testid]="'working-day-' + day + '-error'"
                >
                  {{ 'workingHoursEditor.' + dayError | translate }}
                </p>
              }

              <div class="working-hours-editor__actions">
                <button
                  mat-stroked-button
                  type="button"
                  [attr.data-testid]="'working-day-' + day + '-add'"
                  (click)="addSlot(day)"
                >
                  {{ 'workingHoursEditor.addSlot' | translate }}
                </button>
                @if (canApplyToOtherDays(day)) {
                  <button
                    mat-stroked-button
                    type="button"
                    [attr.data-testid]="'working-day-' + day + '-apply-all'"
                    (click)="applyToOtherOpenDays(day)"
                  >
                    {{ 'workingHoursEditor.applyToOtherDays' | translate }}
                  </button>
                }
              </div>
            </div>
          }
        </mat-expansion-panel>
      }
    </mat-accordion>
  `,
  styles: `
    :host {
      display: block;
    }

    .working-hours-editor__slots {
      padding-block: 12px 4px;
    }

    /* The pickers open a panel downward, and the actions sat close enough that
       the panel covered them. */
    .working-hours-editor__slot {
      margin-block-end: 8px;
    }

    .working-hours-editor__description {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 16px;
      flex-wrap: wrap;
    }

    .working-hours-editor__summary {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .working-hours-editor__summary--invalid,
    .working-hours-editor__error {
      color: var(--dangerColor);
    }

    .working-hours-editor__error {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-block: 0 12px;
    }

    .working-hours-editor__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-block-start: 20px;
      padding-block-start: 16px;
      border-block-start: 1px solid rgba(128, 128, 128, 0.18);
    }
  `,
})
export class WorkingHoursEditorComponent {
  /**
   * Stored week from `GET /tenants/{id}`. Hydrating from it is what lets the
   * operator see the current schedule before replacing it; the API returns only
   * the days it has, so the rest stay closed.
   */
  readonly initialDays = input<readonly WorkingHour[]>([]);

  readonly days = new FormArray<FormGroup<DayControls>>(
    WeekDayValues.map((day) => this.createDayGroup(day)),
  );

  /**
   * Bumped on every edit. The form array is not reactive, so this is what makes
   * `dayErrors` and `isValid` recompute — and, because the template reads them,
   * what re-renders this OnPush component.
   */
  private readonly revision = signal(0);
  private readonly instanceId = nextEditorId++;

  /**
   * The template renders from this rather than reading `days.controls`
   * directly. A `FormArray` is not reactive, so a template that touched it
   * straight would never re-render under OnPush when `setDayOpen` or a slot
   * edit changed it — every read has to go through `revision`.
   */
  readonly daysView = computed(() => {
    this.revision();
    return this.days.controls.map((group) => ({
      day: group.controls.day.value,
      isOpen: group.controls.is_open.value,
      slots: group.controls.slots.controls,
      summary: this.summarize(group),
    }));
  });

  readonly dayErrors = computed(() => {
    this.revision();
    return this.computeDayErrors();
  });

  /** A signal, not a method: the host binds it, so it must not re-run per CD pass. */
  readonly isValid = computed(() => Object.keys(this.dayErrors()).length === 0);

  readonly dirty = signal(false);

  constructor() {
    /*
     * A FormArray is not reactive, so editing a slot updates the control but
     * leaves `dayErrors`/`isValid` stale until something bumps `revision`.
     * One subscription on the root array covers every nested slot control,
     * including programmatic writes — more reliable than a per-input template
     * event, which only fires for typing. Hydration below writes with
     * `emitEvent: false`, so it does not come through here.
     */
    this.days.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.revision.update((value) => value + 1));

    // Hydration is not an edit: it must not set `dirty`, or the unsaved-changes
    // guard would fire on a page the operator only looked at.
    effect(() => {
      const stored = this.initialDays();
      const byDay = new Map(stored.map((entry) => [entry.day, entry]));

      this.days.controls.forEach((group) => {
        const entry = byDay.get(group.controls.day.value);
        const isOpen = entry?.is_open === 1;
        group.controls.is_open.setValue(isOpen, { emitEvent: false });
        group.controls.slots.clear({ emitEvent: false });
        if (!isOpen) {
          return;
        }
        (entry?.slots ?? []).forEach((slot) =>
          group.controls.slots.push(
            this.createSlotGroup(normalizeTime(slot.from), normalizeTime(slot.to)),
            { emitEvent: false },
          ),
        );
        if (group.controls.slots.length === 0) {
          group.controls.slots.push(this.createSlotGroup(), { emitEvent: false });
        }
      });

      this.revision.update((value) => value + 1);
    });
  }

  /** Unique per instance so two editors on one page cannot collide on ids. */
  slotFieldId(day: WeekDay, index: number, bound: 'from' | 'to'): string {
    return `working-hours-${this.instanceId}-${day}-${index}-${bound}`;
  }

  dayErrorId(day: WeekDay): string {
    return `working-hours-${this.instanceId}-${day}-error`;
  }

  toWorkingDays(): WorkingDay[] {
    return this.days.controls.map((group) => ({
      day: group.controls.day.value,
      is_open: group.controls.is_open.value ? 1 : 0,
      slots: group.controls.is_open.value
        ? group.controls.slots.controls.map((slot) => ({
            from: normalizeTime(slot.controls.from.value),
            to: normalizeTime(slot.controls.to.value),
          }))
        : [],
    }));
  }

  setDayOpen(day: WeekDay, open: boolean): void {
    const group = this.dayGroup(day);
    group.controls.is_open.setValue(open);
    if (!open) {
      group.controls.slots.clear();
    } else if (group.controls.slots.length === 0) {
      // Opening a day used to push a blank pair, so the operator typed both
      // times seven times over. Seed it from what this tenant already does.
      const seed = this.defaultSlot();
      group.controls.slots.push(this.createSlotGroup(seed.from, seed.to));
    }
    this.markDirty();
  }

  addSlot(day: WeekDay): void {
    this.dayGroup(day).controls.slots.push(this.createSlotGroup());
    this.markDirty();
  }

  removeSlot(day: WeekDay, index: number): void {
    this.dayGroup(day).controls.slots.removeAt(index);
    this.markDirty();
  }

  /** Only worth offering when this day has hours and another open day exists. */
  canApplyToOtherDays(day: WeekDay): boolean {
    this.revision();
    if (this.completeSlots(this.dayGroup(day)).length === 0) {
      return false;
    }
    return this.days.controls.some(
      (group) => group.controls.day.value !== day && group.controls.is_open.value,
    );
  }

  /**
   * Copies this day's hours onto every *other open* day. Deliberately does not
   * open closed days — which days trade is a separate decision from when.
   */
  applyToOtherOpenDays(day: WeekDay): void {
    const source = this.completeSlots(this.dayGroup(day));
    if (source.length === 0) {
      return;
    }

    this.days.controls.forEach((group) => {
      if (group.controls.day.value === day || !group.controls.is_open.value) {
        return;
      }
      group.controls.slots.clear();
      source.forEach((slot) => group.controls.slots.push(this.createSlotGroup(slot.from, slot.to)));
    });
    this.markDirty();
  }

  /** A slot input changed; bump the revision so validity and the view refresh. */
  onSlotChange(): void {
    this.markDirty();
  }

  /**
   * The most common complete range already in the week, so a newly opened day
   * matches its neighbours. Falls back to business hours only when there is
   * nothing to learn from.
   */
  private defaultSlot(): SlotRange {
    const tally = new Map<string, { range: SlotRange; count: number }>();

    this.days.controls.forEach((group) => {
      if (!group.controls.is_open.value) {
        return;
      }
      this.completeSlots(group).forEach((range) => {
        const key = `${range.from}-${range.to}`;
        const existing = tally.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          tally.set(key, { range, count: 1 });
        }
      });
    });

    let best: { range: SlotRange; count: number } | undefined;
    tally.forEach((entry) => {
      if (!best || entry.count > best.count) {
        best = entry;
      }
    });

    return best ? { ...best.range } : { ...FALLBACK_SLOT };
  }

  private completeSlots(group: FormGroup<DayControls>): SlotRange[] {
    return group.controls.slots.controls
      .map((slot) => ({
        from: normalizeTime(slot.controls.from.value),
        to: normalizeTime(slot.controls.to.value),
      }))
      .filter((slot) => slot.from !== '' && slot.to !== '');
  }

  private summarize(group: FormGroup<DayControls>): string {
    if (!group.controls.is_open.value) {
      return '';
    }
    return this.completeSlots(group)
      .map((slot) => `${slot.from}–${slot.to}`)
      .join(', ');
  }

  private createDayGroup(day: WeekDay): FormGroup<DayControls> {
    return new FormGroup<DayControls>({
      day: new FormControl(day, { nonNullable: true }),
      is_open: new FormControl(false, { nonNullable: true }),
      slots: new FormArray<FormGroup<SlotControls>>([]),
    });
  }

  private createSlotGroup(from = '', to = ''): FormGroup<SlotControls> {
    return new FormGroup<SlotControls>({
      from: new FormControl(from, { nonNullable: true }),
      to: new FormControl(to, { nonNullable: true }),
    });
  }

  private dayGroup(day: WeekDay): FormGroup<DayControls> {
    const group = this.days.controls.find((control) => control.controls.day.value === day);
    if (!group) {
      throw new Error(`Unknown week day: ${day}`);
    }
    return group;
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.revision.update((value) => value + 1);
  }

  private computeDayErrors(): Partial<Record<WeekDay, DayError>> {
    const errors: Partial<Record<WeekDay, DayError>> = {};

    this.days.controls.forEach((group) => {
      if (!group.controls.is_open.value) {
        return;
      }

      const day = group.controls.day.value;
      const slots = group.controls.slots.controls.map((slot) => ({
        from: normalizeTime(slot.controls.from.value),
        to: normalizeTime(slot.controls.to.value),
      }));

      if (slots.length === 0 || slots.some((slot) => !slot.from || !slot.to)) {
        errors[day] = 'slotRequired';
        return;
      }

      if (slots.some((slot) => slot.from >= slot.to)) {
        errors[day] = 'rangeInvalid';
        return;
      }

      const ordered = [...slots].sort((left, right) => left.from.localeCompare(right.from));
      for (let index = 1; index < ordered.length; index++) {
        if (ordered[index]!.from < ordered[index - 1]!.to) {
          errors[day] = 'rangeOverlap';
          return;
        }
      }
    });

    return errors;
  }
}
