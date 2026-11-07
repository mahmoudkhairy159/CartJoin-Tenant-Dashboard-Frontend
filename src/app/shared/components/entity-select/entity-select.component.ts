import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription, finalize, of, switchMap } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { fieldError } from '@shared/forms/form-errors';

export interface EntitySelectQuery {
  search?: string;
  per_page: number;
}

export type EntitySelectSource = (
  query: EntitySelectQuery,
) => Observable<Paginated<DropdownOption> | undefined>;

let nextEntitySelectId = 0;

/** First attempt when turning a stored id into a label. */
const RESOLVE_PAGE_SIZE = 100;

/**
 * Ceiling for the widened second attempt. Reference tables (countries, states)
 * sit well under this; it exists so a picker over a large entity list degrades
 * to an unresolved `#id` rather than downloading the table.
 */
const RESOLVE_MAX_PAGE_SIZE = 1000;

/** Sentinel: `null` and `undefined` are both legitimate reload-token values. */
const UNSET_RELOAD_TOKEN = Symbol('entity-select.reloadToken.unset');

/**
 * Remote entity picker in the Tagus select wrapper (`.tagus-form-group
 * without-icon`). The input stays a `mat-autocomplete`: options come from the
 * backend's `list-dropdown` endpoints with server-side search, which a static
 * `mat-select` cannot express.
 */
@Component({
  selector: 'app-entity-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  template: `
    <div
      class="tagus-form-group without-icon entity-select"
      [class.entity-select--compact]="compact()"
    >
      @if (!compact()) {
        <label class="d-block mb-12 fw-semibold gray-color" [attr.for]="inputId">
          {{ label() }}
          @if (required()) {
            <span>*</span>
          }
        </label>
      }
      <mat-form-field
        appearance="fill"
        subscriptSizing="dynamic"
        hideRequiredMarker
        [floatLabel]="searchText() ? 'always' : 'auto'"
      >
        <!-- Form mode: floating label only — a matching input placeholder stacks
             on top of the value when MatAutocomplete briefly writes a non-string
             selection. floatLabel is driven off the text signal because the
             value arrives through a value binding: MatInput recomputes its empty
             state from user events only, so a programmatic write (restoring a
             filter from the URL, resolving a label by id) would otherwise leave
             the label sitting on top of the value.
             Compact / filter-bar mode: no mat-label (41px fields have no room to
             float one). Placeholder shows only while empty, matching mat-select. -->
        @if (!compact()) {
          <mat-label>{{ placeholder() }}</mat-label>
        }
        <input
          matInput
          type="text"
          [id]="inputId"
          [value]="searchText()"
          [disabled]="disabled()"
          [required]="required()"
          [attr.aria-label]="compact() ? label() : null"
          [attr.placeholder]="compactPlaceholder()"
          [matAutocomplete]="autocomplete"
          #autocompleteTrigger="matAutocompleteTrigger"
          [attr.aria-busy]="loading() ? 'true' : null"
          [attr.aria-describedby]="describedByIds()"
          [attr.aria-invalid]="errorMessage() || invalid() ? 'true' : null"
          (input)="onSearchInput($event)"
          (blur)="markTouched()"
        />
        @if (loading()) {
          <mat-spinner matSuffix diameter="18" />
        } @else {
          <!-- Same caret family as mat-select; toggles the panel closed without a pick. -->
          <i
            matSuffix
            class="ri-arrow-down-s-line entity-select__chevron"
            aria-hidden="true"
            (mousedown)="$event.preventDefault()"
            (click)="togglePanel($event)"
          ></i>
        }

        <mat-autocomplete
          #autocomplete="matAutocomplete"
          [displayWith]="displayOption"
          (opened)="onAutocompleteOpened()"
          (closed)="onAutocompleteClosed()"
          (optionSelected)="selectOption($event.option.value)"
        >
          @if (!loading() && options().length === 0) {
            <mat-option disabled>
              {{ 'entitySelect.noMatches' | translate }}
            </mat-option>
          }
          @for (option of options(); track option.id) {
            <mat-option [value]="option">
              <span class="entity-select__option">
                @if (option.image_url; as imageUrl) {
                  <img [src]="imageUrl" alt="" />
                }
                <span>{{ option.name }}</span>
              </span>
            </mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    </div>

    @if (errorMessage(); as message) {
      <p class="entity-select__error" [id]="errorId" role="alert">{{ message | translate }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .entity-select mat-form-field {
      width: 100%;
    }

    .entity-select__option {
      display: inline-flex;
      align-items: center;
      min-width: 0;
      gap: 8px;
    }

    .entity-select__option img {
      width: 24px;
      height: 24px;
      flex: 0 0 auto;
      border-radius: 50%;
      object-fit: cover;
    }

    .entity-select__chevron {
      color: var(--paragraphColor);
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
    }

    .entity-select__error {
      margin: 4px 0 0;
      color: var(--dangerColor);
      font-size: var(--mat-form-field-subscript-text-size, 0.75rem);
      font-weight: var(--mat-form-field-subscript-text-weight, 400);
      line-height: var(--mat-form-field-subscript-text-line-height, 1rem);
    }
  `,
})
export class EntitySelectComponent implements ControlValueAccessor, OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly autocompleteTrigger = viewChild.required(MatAutocompleteTrigger);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private requestSubscription: Subscription | null = null;
  /**
   * Kept apart from `requestSubscription`: the option-list load and the
   * resolve-a-stored-id-to-its-label fetch race on mount, and sharing one
   * handle let whichever started second cancel the other. When the resolve
   * lost that race its `#id` fallback never ran either, so a picker holding an
   * unresolvable id rendered blank instead of showing anything at all.
   */
  private resolveSubscription: Subscription | null = null;
  /** Removes the capture-phase outside listener attached while the panel is open. */
  private detachOutsideClose: (() => void) | null = null;
  private initialized = false;
  private pendingResolveId: number | null = null;
  /**
   * The last value handed to `onChange` — picked, typed-away, or cleared here.
   * `writeValue` echoes from a parent bound with `[ngModel]` carry this value
   * back; re-applying them would wipe the text the operator is typing, so
   * writes equal to it are dropped.
   */
  private lastEmittedValue: number | null = null;
  /** Distinguishes the reload effect's mount run from a genuine token change. */
  private lastReloadToken: unknown = UNSET_RELOAD_TOKEN;

  readonly label = input.required<string>();
  readonly placeholder = input<string>('');
  readonly source = input.required<EntitySelectSource>();
  readonly required = input(false);
  /**
   * Filter-bar / toolbar mode: hide the outer label and mat-label, and use an
   * input placeholder only while empty. Compact 41px fields (filter popover)
   * have no room for a floating label, which otherwise stacks on the value.
   * The parent supplies the visible field label (e.g. `filter-bar__label`).
   */
  readonly compact = input(false);
  /**
   * Opt-in refetch trigger. Options are otherwise loaded once on init and on
   * every search keystroke, which is right for a picker whose option set is
   * fixed — but wrong for one scoped to a parent selection: changing the
   * country must reload the states.
   *
   * Pass any value that changes when the option set should change (a parent id
   * works). Left at its default, this component behaves exactly as before.
   */
  readonly reloadToken = input<unknown>(null);
  /**
   * Extra `aria-describedby` id(s) from a host that wraps this control and
   * owns the message — app-entity-multi-picker renders its own error because
   * the form control lives on the wrapper, not on this search input.
   */
  readonly describedBy = input<string | null>(null);
  /** Host-driven invalid state, for the same wrapper case. */
  readonly invalid = input(false);

  /**
   * Emits the `DropdownOption` behind every value this component settles on —
   * picked by hand, resolved from a programmatic id, or `null` when cleared.
   * Consumers that must label an id they never saw selected (the filter bar's
   * entity chips, R-101) subscribe here instead of re-resolving it themselves.
   */
  readonly selectedOptionChange = output<DropdownOption | null>();

  readonly options = signal<readonly DropdownOption[]>([]);
  readonly loading = signal(false);
  readonly selectedId = signal<number | null>(null);
  readonly searchText = signal('');
  readonly disabled = signal(false);
  readonly inputId = `entity-select-${nextEntitySelectId}`;
  readonly errorId = `entity-select-error-${nextEntitySelectId++}`;

  /** Compact mode only: placeholder while empty; omit the attribute otherwise. */
  compactPlaceholder(): string | null {
    return this.compact() && !this.searchText() ? this.placeholder() || null : null;
  }

  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }

    effect(() => {
      const token = this.reloadToken();
      untracked(() => {
        // ngOnInit owns the first load. This effect also runs once on mount,
        // so the first token is recorded rather than acted on — otherwise
        // every instance would issue the same request twice.
        const isFirstRun = this.lastReloadToken === UNSET_RELOAD_TOKEN;
        this.lastReloadToken = token;

        if (isFirstRun || !this.initialized) {
          return;
        }

        this.options.set([]);
        this.loadOptions({ per_page: RESOLVE_PAGE_SIZE });
      });
    });

    this.destroyRef.onDestroy(() => {
      this.cancelSearchTimer();
      this.requestSubscription?.unsubscribe();
      this.resolveSubscription?.unsubscribe();
      this.detachOutsideClose?.();
    });
  }

  ngOnInit(): void {
    this.watchControlState();
    this.loadOptions();
    this.initialized = true;
  }

  writeValue(value: number | null): void {
    if (value === this.lastEmittedValue) {
      return;
    }

    this.resolveSubscription?.unsubscribe();
    this.lastEmittedValue = value;
    this.selectedId.set(value);
    if (value == null) {
      this.pendingResolveId = null;
      this.searchText.set('');
      this.selectedOptionChange.emit(null);
      return;
    }

    const known = this.options().find((option) => option.id === value);
    if (known) {
      this.pendingResolveId = null;
      this.searchText.set(known.name);
      this.selectedOptionChange.emit(known);
      return;
    }

    this.pendingResolveId = value;
    this.resolveSelectedLabel(value);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  onSearchInput(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    this.resolveSubscription?.unsubscribe();
    this.searchText.set(inputElement.value);
    this.selectedId.set(null);
    this.pendingResolveId = null;
    this.lastEmittedValue = null;
    this.onChange(null);
    this.scheduleLoad();
  }

  selectOption(option: DropdownOption): void {
    this.selectedId.set(option.id);
    this.pendingResolveId = null;
    this.searchText.set(option.name);
    this.lastEmittedValue = option.id;
    this.onChange(option.id);
    this.selectedOptionChange.emit(option);
    this.markTouched();
  }

  /**
   * MatAutocomplete writes the selected `mat-option` value into the input.
   * Options are full {@link DropdownOption} objects — without this mapper the
   * trigger shows `[object Object]` (and leaves the floating label overlapping).
   */
  readonly displayOption = (value: DropdownOption | string | null): string => {
    if (value == null || value === '') {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    return value.name;
  };

  /**
   * MatAutocomplete's outside-click stream ignores events while the input still
   * has focus. Nested in a MatMenu (every filter-bar popover), clicks on
   * non-focusable chrome leave focus on the input — so the panel never closes
   * without a selection. Capture-phase pointerdown closes regardless of focus
   * and does not dismiss the parent menu.
   */
  onAutocompleteOpened(): void {
    this.detachOutsideClose?.();

    const onPointerDown = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (this.host.nativeElement.contains(target)) {
        return;
      }
      if (target instanceof Element && target.closest('.mat-mdc-autocomplete-panel')) {
        return;
      }
      this.autocompleteTrigger().closePanel();
    };

    // Skip the same gesture that opened the panel.
    queueMicrotask(() => {
      document.addEventListener('mousedown', onPointerDown, true);
      document.addEventListener('touchstart', onPointerDown, true);
      this.detachOutsideClose = () => {
        document.removeEventListener('mousedown', onPointerDown, true);
        document.removeEventListener('touchstart', onPointerDown, true);
        this.detachOutsideClose = null;
      };
    });
  }

  onAutocompleteClosed(): void {
    this.detachOutsideClose?.();
  }

  /** Chevron mirrors mat-select: dismiss without picking, or open when closed. */
  togglePanel(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.disabled()) {
      return;
    }

    const trigger = this.autocompleteTrigger();
    if (trigger.panelOpen) {
      trigger.closePanel();
      return;
    }

    const input = this.host.nativeElement.querySelector(
      `#${this.inputId}`,
    ) as HTMLInputElement | null;
    input?.focus();
    trigger.openPanel();
  }

  markTouched(): void {
    this.onTouched();
  }

  errorMessage(): string | null {
    const control = this.ngControl?.control;
    return control ? fieldError(control) : null;
  }

  /** The host's ids first, then this control's own error while it is shown. */
  describedByIds(): string | null {
    const ids = [this.describedBy(), this.errorMessage() ? this.errorId : null].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  private watchControlState(): void {
    this.ngControl?.control?.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.changeDetector.markForCheck());
  }

  private scheduleLoad(): void {
    this.cancelSearchTimer();
    const delay = this.initialized ? 300 : 0;
    this.searchTimer = setTimeout(() => this.loadOptions(), delay);
  }

  private loadOptions(query = toEntitySelectQuery(this.searchText())): void {
    this.cancelSearchTimer();
    this.requestSubscription?.unsubscribe();

    this.loading.set(true);
    this.requestSubscription = this.source()(query)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (page) => {
          const items = page?.items ?? [];
          this.options.set(items);
          this.applyPendingSelection(items);
        },
        // A failed lookup (tunnel hiccup, 502, renewal race) must not surface
        // as the global "Something went wrong." toast — the picker just shows
        // an empty option list until the next keystroke re-queries.
        error: () => this.options.set([]),
      });
  }

  /**
   * Turns a stored id into its label for display.
   *
   * The first page is usually enough, but a stored value can sit outside it —
   * a country picker holding Egypt against a ~250-row table resolved to a bare
   * `#65`, because the id was simply not in the first hundred rows. So when the
   * first page misses and the total says there is more to look at, widen the
   * request **once** and try again. One extra call, only in the case that would
   * otherwise render an id to the operator; the page size is capped so a picker
   * over a large entity list can never pull the whole table down.
   */
  private resolveSelectedLabel(id: number): void {
    this.resolveSubscription?.unsubscribe();
    this.loading.set(true);
    this.resolveSubscription = this.source()({ per_page: RESOLVE_PAGE_SIZE })
      .pipe(
        switchMap((page) => {
          const items = page?.items ?? [];
          if (items.some((item) => item.id === id)) {
            return of(page);
          }

          const total = page?.pagination.total ?? 0;
          if (total <= RESOLVE_PAGE_SIZE) {
            return of(page);
          }

          return this.source()({ per_page: Math.min(total, RESOLVE_MAX_PAGE_SIZE) });
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (page) => {
          const items = page?.items ?? [];
          this.options.set(items);
          this.applyPendingSelection(items);
          if (this.pendingResolveId === id && !items.some((item) => item.id === id)) {
            this.searchText.set(`#${id}`);
          }
        },
        // Same policy as loadOptions(): a failed label resolution degrades to
        // the bare id instead of an unhandled global error toast.
        error: () => {
          if (this.pendingResolveId === id) {
            this.searchText.set(`#${id}`);
          }
        },
      });
  }

  private applyPendingSelection(items: readonly DropdownOption[]): void {
    const pending = this.pendingResolveId;
    if (pending == null) {
      return;
    }

    const match = items.find((item) => item.id === pending);
    if (match) {
      this.searchText.set(match.name);
      this.pendingResolveId = null;
      this.selectedOptionChange.emit(match);
    }
  }

  private cancelSearchTimer(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }
}

function toEntitySelectQuery(searchText: string): EntitySelectQuery {
  const search = searchText.trim();
  return search ? { search, per_page: 100 } : { per_page: 100 };
}
