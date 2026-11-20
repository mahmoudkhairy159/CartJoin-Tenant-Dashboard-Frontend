import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { startWith } from 'rxjs';

import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import {
  MORPH_ACTOR_CLASSES,
  MorphActorClass,
  MorphActorKind,
  morphActorKind,
} from '@shared/utils/morph-actor';

/** One allow-listed actor kind, its display label, and where its ids come from. */
export interface MorphActorSelectOption {
  kind: MorphActorKind;
  /** Already-translated label — this control owns no feature copy. */
  label: string;
  /** That actor's own list/dropdown endpoint, via its feature API service. */
  source: EntitySelectSource;
}

/**
 * A **closed** picker for a polymorphic `{type, id}` pair.
 *
 * It exists because some morph columns are written with **no server-side
 * validation at all**: `support_tickets.assigned_type` is `nullable|string`
 * with no `Rule::in` and no morph-map constraint, and `assigned_id` is
 * `nullable|integer` with no `exists:` (support-tickets.md Constraint 7). An
 * arbitrary string is persisted verbatim, and the next `show` that eager-loads
 * the relation tries to resolve it as a class — a corrupt value turns a working
 * detail request into a 500.
 *
 * The mitigation is entirely structural:
 *
 * - the class half is a `mat-select` whose only options are the
 *   {@link MORPH_ACTOR_CLASSES} allow-list entries the host passed in, so the
 *   control **cannot emit an arbitrary type** — there is no free-text path;
 * - the id half is an `entity-select` bound to the **selected actor's own**
 *   list endpoint, so an id can only come from a record that exists;
 * - changing the class clears the id (an `Admin` id is meaningless once the
 *   type becomes `VendorAdmin`) and reloads the option set through
 *   `reloadToken`.
 *
 * Both halves are host-owned `FormControl`s rather than an internal value
 * object, so a 422 on `assigned_id` or `assigned_type` maps straight onto its
 * own control the way every other field does.
 */
@Component({
  selector: 'app-morph-actor-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatFormFieldModule,
    MatSelectModule,
    EntitySelectComponent,
  ],
  template: `
    <div class="morph-actor-select">
      <div class="tagus-form-group without-icon morph-actor-select__type">
        <span class="d-block mb-12 fw-medium gray-color">{{ typeLabel() }}</span>
        <mat-form-field appearance="fill">
          <mat-label>{{ typeLabel() }}</mat-label>
          <mat-select
            [formControl]="typeControl()"
            [attr.data-testid]="testId() + '-type'"
            (selectionChange)="onTypeChanged()"
          >
            <mat-option [value]="null">{{ clearLabel() }}</mat-option>
            @for (option of options(); track option.kind) {
              <mat-option [value]="classFor(option.kind)">{{ option.label }}</mat-option>
            } @empty {
              <mat-option disabled>{{ 'entitySelect.empty' | translate }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>

      <div class="morph-actor-select__id" [attr.data-testid]="testId() + '-id'">
        @if (activeOption(); as active) {
          <app-entity-select
            [label]="idLabel()"
            [placeholder]="idPlaceholder()"
            [source]="active.source"
            [reloadToken]="selectedClass()"
            [formControl]="idControl()"
          />
        } @else {
          <p class="morph-actor-select__hint gray-color mb-0">{{ emptyHint() | translate }}</p>
        }
      </div>
    </div>
  `,
  styles: `
    .morph-actor-select {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 0 20px;
      align-items: start;
    }

    .morph-actor-select__hint {
      /* Aligns with the sibling field's control box rather than its label. */
      margin-block-start: 44px;
      font-size: var(--cj-text-sm);
    }

    @media (max-width: 767px) {
      .morph-actor-select__hint {
        margin-block-start: 0;
      }
    }
  `,
})
export class MorphActorSelectComponent {
  private readonly destroyRef = inject(DestroyRef);

  /** Holds the fully-qualified class name, or `null` for "unassigned". */
  readonly typeControl = input.required<FormControl<MorphActorClass | null>>();
  readonly idControl = input.required<FormControl<number | null>>();
  /** The allow-list. Anything not listed here is unreachable from this control. */
  readonly options = input.required<readonly MorphActorSelectOption[]>();
  readonly typeLabel = input.required<string>();
  readonly idLabel = input.required<string>();
  readonly idPlaceholder = input('');
  /** Label for the "no assignee" option — selecting it clears both halves. */
  readonly clearLabel = input.required<string>();
  /** i18n key shown in place of the id picker while no class is chosen. */
  readonly emptyHint = input('morphActor.chooseTypeFirst');
  readonly testId = input('morph-actor');

  /**
   * A `FormControl` value is not a signal, so the selected class is mirrored
   * into one. The subscription (rather than a read inside `computed`) is what
   * makes a host `patchValue` — the detail page hydrating the form from the
   * fetched ticket — re-render the id picker.
   */
  private readonly selectedClassSignal = signal<MorphActorClass | null>(null);

  readonly selectedClass = this.selectedClassSignal.asReadonly();

  /** The option matching the currently selected class, or `null`. */
  readonly activeOption = computed<MorphActorSelectOption | null>(() => {
    const kind = morphActorKind(this.selectedClassSignal());
    return kind ? (this.options().find((option) => option.kind === kind) ?? null) : null;
  });

  constructor() {
    effect(() => {
      const control = this.typeControl();
      untracked(() => {
        control.valueChanges
          .pipe(startWith(control.value), takeUntilDestroyed(this.destroyRef))
          // Only an allow-listed class ever reaches the signal; anything else
          // (a corrupt stored value round-tripped by a host) renders as
          // "unassigned" rather than as a broken picker.
          .subscribe((value) => this.selectedClassSignal.set(normalizeClass(value)));
      });
    });
  }

  classFor(kind: MorphActorKind): MorphActorClass {
    return MORPH_ACTOR_CLASSES[kind];
  }

  /**
   * An id is only meaningful under the class it was picked from, so switching
   * class discards it rather than silently re-pointing it at another table.
   */
  onTypeChanged(): void {
    const idControl = this.idControl();
    if (idControl.value !== null) {
      idControl.setValue(null);
      idControl.markAsDirty();
    }
  }
}

function normalizeClass(value: MorphActorClass | null): MorphActorClass | null {
  const kind = morphActorKind(value);
  return kind ? MORPH_ACTOR_CLASSES[kind] : null;
}
