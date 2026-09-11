import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';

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
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => EntityMultiPickerComponent),
      multi: true,
    },
  ],
  template: `
    <div class="entity-multi-picker" [class.is-disabled]="disabled()">
      <app-entity-select
        [label]="label()"
        [placeholder]="placeholder()"
        [source]="source()"
        (selectedOptionChange)="onSelected($event)"
      />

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
      gap: 10px;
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
      border-radius: 20px;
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
        background-color: rgba(220, 53, 69, 0.1);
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
export class EntityMultiPickerComponent implements ControlValueAccessor {
  /** Searchable feed the host binds — same shape as `app-entity-select`. */
  readonly source = input.required<EntitySelectSource>();
  readonly label = input('');
  readonly placeholder = input('');

  readonly entries = signal<readonly { id: number; name: string }[]>([]);
  readonly disabled = signal(false);

  private onChange: (value: readonly number[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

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
