import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormsModule, NgControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { fieldError } from '@shared/forms/form-errors';

let nextEntityMultiPickerId = 0;

/**
 * Tenant-scoped multi picker for coupon product/category restrictions.
 *
 * The backend exposes no multi endpoint here: products have no dropdown at
 * all and categories' dropdown is single-value. This control composes the
 * shared `app-entity-select` (search + pick one) with Tagus-style removal
 * chips, so a restriction set is built by adding one entity at a time. It is
 * a plain CVA over `readonly number[]`; the omitted-vs-empty distinction of
 * the update payload lives in `coupon-form-payload`, not here.
 */
@Component({
  selector: 'app-entity-multi-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, FormsModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <div class="entity-multi-picker" [class.is-disabled]="disabled()">
      <!--
        The form control lives on this wrapper, so the inner search input has
        none of its own; the hint and error ids are handed down to it instead.
      -->
      <app-entity-select
        [label]="label()"
        [placeholder]="placeholder()"
        [source]="source()"
        [describedBy]="describedByIds()"
        [invalid]="!!errorMessage()"
        (selectedOptionChange)="onSelected($event)"
      />

      @if (hint()) {
        <p class="entity-multi-picker__hint" [id]="hintId">{{ hint() }}</p>
      }

      @if (errorMessage(); as message) {
        <p class="entity-multi-picker__error mat-mdc-form-field-error" role="alert" [id]="errorId">
          {{ message | translate }}
        </p>
      }

      @if (entries().length > 0) {
        <div class="entity-multi-picker__chips" role="list" [attr.aria-label]="label()">
          @for (entry of entries(); track entry.id) {
            <span class="entity-multi-picker__chip" role="listitem">
              <bdi dir="auto">{{ entry.name }}</bdi>
              <button
                type="button"
                class="entity-multi-picker__remove"
                [disabled]="disabled()"
                [attr.aria-label]="'pickers.removeSelected' | translate: { name: entry.name }"
                (click)="remove(entry.id)"
              >
                <i class="ri-close-line" aria-hidden="true"></i>
              </button>
            </span>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .entity-multi-picker {
      display: grid;
      gap: var(--appSpace2);
    }

    .entity-multi-picker__hint {
      margin: 0;
      color: var(--paragraphColor);
      font-size: 0.8125rem;
    }

    .entity-multi-picker__error {
      margin: 0;
      font-size: 12px;
      color: var(--dangerColor);
    }

    /* Tagus chip treatment: soft border, pill radius, muted close icon. */
    .entity-multi-picker__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .entity-multi-picker__chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 4px 6px 4px 12px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusBadge);
      background-color: var(--appMutedSurfaceColor);
      font-size: 0.8125rem;

      bdi {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .entity-multi-picker__remove {
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      padding: 0;
      color: var(--paragraphColor);
      background: none;
      border: none;
      border-radius: 50%;
      cursor: pointer;

      &:hover:not(:disabled),
      &:focus-visible:not(:disabled) {
        color: var(--dangerColor);
        background-color: color-mix(in srgb, var(--dangerColor) 10%, transparent);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.5;
      }
    }

    .entity-multi-picker.is-disabled {
      opacity: 0.6;
      pointer-events: none;
    }

    :host-context(body.dark-theme) .entity-multi-picker__chip {
      border-color: var(--appBorderColor);
      background-color: var(--appElevatedSurfaceColor);
    }
  `,
})
export class EntityMultiPickerComponent implements ControlValueAccessor, OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });

  /** Searchable feed the host binds — same shape as `app-entity-select`. */
  readonly source = input.required<EntitySelectSource>();
  readonly label = input('');
  readonly placeholder = input('');
  /** Optional helper text under the search input; empty renders nothing. */
  readonly hint = input('');

  readonly entries = signal<readonly { id: number; name: string }[]>([]);
  readonly disabled = signal(false);

  private readonly instanceId = nextEntityMultiPickerId++;
  readonly hintId = `entity-multi-picker-${this.instanceId}-hint`;
  readonly errorId = `entity-multi-picker-${this.instanceId}-error`;

  /** Bumped on every control event; `fieldError` reads non-reactive state. */
  private readonly controlRevision = signal(0);

  readonly errorMessage = computed(() => {
    this.controlRevision();
    const control = this.ngControl?.control;
    return control ? fieldError(control) : null;
  });

  readonly describedByIds = computed(() => {
    const ids = [this.hint() ? this.hintId : null, this.errorMessage() ? this.errorId : null];
    const present = ids.filter(Boolean);
    return present.length > 0 ? present.join(' ') : null;
  });

  private onChange: (value: readonly number[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    // Registered here rather than through NG_VALUE_ACCESSOR so the control can
    // be injected and its error rendered, as app-entity-select does.
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
  }

  ngOnInit(): void {
    this.ngControl?.control?.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.controlRevision.update((value) => value + 1);
      this.changeDetector.markForCheck();
    });
  }

  writeValue(value: readonly number[] | null): void {
    this.entries.set((value ?? []).map((id) => ({ id, name: `#${id}` })));
  }

  registerOnChange(fn: (value: readonly number[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  /** Pre-seeds readable names for ids already on the form (edit hydration). */
  labelEntries(labels: Readonly<Record<number, string>>): void {
    this.entries.update((current) =>
      current.map((entry) => ({ ...entry, name: labels[entry.id] ?? entry.name })),
    );
  }

  onSelected(option: { id: number; name: string } | null): void {
    if (option === null) {
      return;
    }
    this.entries.update((current) =>
      current.some((entry) => entry.id === option.id)
        ? current
        : [...current, { id: option.id, name: option.name }],
    );
    this.emit();
  }

  remove(id: number): void {
    this.entries.update((current) => current.filter((entry) => entry.id !== id));
    this.emit();
  }

  private emit(): void {
    this.onTouched();
    this.onChange(this.entries().map((entry) => entry.id));
  }
}
