import { DEFAULT_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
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
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize, switchMap, timer } from 'rxjs';

import { DropdownOption } from '@domain/models/dropdown-option.model';
import { fieldError } from '@shared/forms/form-errors';
import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';

import {
  EntitySelectOptionsService,
  EntitySelectQuery,
  EntitySelectSource,
} from './entity-select-options.service';
export type { EntitySelectQuery, EntitySelectSource } from './entity-select-options.service';

let nextEntitySelectId = 0;

/** Sentinel: `null` and `undefined` are both legitimate reload-token values. */
const PREVIOUS_OPTION_PAGE = Symbol('entity-select.previousPage');
const NEXT_OPTION_PAGE = Symbol('entity-select.nextPage');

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
    MediaCellComponent,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    TranslatePipe,
    RouterLink,
  ],
  template: `
    <div
      class="tagus-form-group without-icon entity-select"
      [class.entity-select--compact]="compact()"
    >
      @if (!compact()) {
        <label class="d-block mb-12 fw-medium gray-color" [attr.for]="inputId">
          {{ label() }}
          @if (required()) {
            <span>*</span>
          }
        </label>
      }
      <mat-form-field appearance="fill" subscriptSizing="dynamic" hideRequiredMarker>
        <!-- One external label in forms; compact filters use the accessible label. -->

        <input
          matInput
          type="text"
          [id]="inputId"
          [value]="searchText()"
          [disabled]="disabled()"
          [required]="required()"
          [attr.aria-label]="label()"
          [attr.placeholder]="compactPlaceholder()"
          [matAutocomplete]="autocomplete"
          #autocompleteTrigger="matAutocompleteTrigger"
          [attr.aria-busy]="loading() ? 'true' : null"
          [attr.aria-describedby]="describedByIds()"
          [attr.aria-invalid]="errorMessage() || invalid() ? 'true' : null"
          (input)="onSearchInput($event)"
          (keydown)="onSearchKeydown($event)"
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
          class="app-entity-select-panel"
          [displayWith]="displayOption"
          (opened)="onAutocompleteOpened()"
          (closed)="onAutocompleteClosed()"
          (optionSelected)="selectOption($event.option.value)"
        >
          @if (!loading() && options().length === 0) {
            <mat-option disabled>
              {{
                (searchText() && !selectedId()
                  ? 'entitySelect.noMatches'
                  : emptyLabel() || 'entitySelect.empty'
                ) | translate
              }}
            </mat-option>
            @if (createRoute(); as route) {
              <a class="app-select-create" [routerLink]="route">{{
                createLabel() || ('actions.create' | translate)
              }}</a>
            }
          }
          @if (!loading() && optionPage() > 1) {
            <mat-option [value]="previousOptionPage">{{ 'paginator.previousPage' | translate }}</mat-option>
          }
          @for (option of options(); track option.id) {
            <mat-option [value]="option">
              @if (optionsHaveMedia()) {
                <!-- One fixed avatar slot per option once any option has an
                     image, so names line up at the inline-start. -->
                <app-media-cell
                  class="entity-select__option"
                  shape="circle"
                  [name]="option.name"
                  [imageUrl]="option.image_url"
                />
              } @else {
                <span class="entity-select__option">
                  <bdi>{{ option.name }}</bdi>
                </span>
              }
            </mat-option>
          }
          @if (!loading() && optionPage() < optionLastPage()) {
            <mat-option [value]="nextOptionPage">{{ 'paginator.nextPage' | translate }}</mat-option>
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
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    .entity-select {
      margin-block-end: 0;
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

    .entity-select__chevron {
      position: static;
      inset: auto;
      display: grid;
      place-items: center;
      inline-size: var(--appSpace5);
      block-size: var(--appSpace5);
      color: var(--paragraphColor);
      font-size: var(--appSpace5);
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
  private readonly labelOptions = inject(EntitySelectOptionsService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly autocompleteTrigger = viewChild.required(MatAutocompleteTrigger);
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
  readonly selectedOption = input<DropdownOption | null>(null);
  readonly emptyLabel = input('');
  readonly createRoute = input<string | null>(null);
  readonly createLabel = input('');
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
  readonly optionPage = signal(1);
  readonly optionLastPage = signal(1);
  readonly previousOptionPage = PREVIOUS_OPTION_PAGE;
  readonly nextOptionPage = NEXT_OPTION_PAGE;
  private optionQuery: EntitySelectQuery = { per_page: DEFAULT_PAGE_SIZE };
  readonly optionsHaveMedia = computed(() => this.options().some((option) => !!option.image_url));
  private readonly loadingOptions = signal(false);
  private readonly resolvingLabel = signal(false);
  readonly loading = computed(() => this.loadingOptions() || this.resolvingLabel());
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

        if (this.selectedId() == null) this.searchText.set('');
        this.labelOptions.clear(this.source());
        this.loadOptions();
      });
    });

    effect(() => {
      const option = this.selectedOption();
      const id = this.selectedId();
      untracked(() => {
        if (option?.id === id && option?.name) {
          this.resolveSubscription?.unsubscribe();
          this.pendingResolveId = null;
          this.labelOptions.remember(this.source(), [option]);
          this.searchText.set(option.name);
          this.selectedOptionChange.emit(option);
        }
      });
    });
    this.destroyRef.onDestroy(() => {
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

    const known = [
      this.selectedOption(),
      this.labelOptions.get(this.source(), value),
      ...this.options(),
    ].find((option) => option?.id === value);
    if (known) {
      this.pendingResolveId = null;
      this.searchText.set(known.name);
      this.selectedOptionChange.emit(known);
      return;
    }

    this.pendingResolveId = value;
    this.searchText.set(`#${value}`);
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

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing) return;

    // Material only prevents implicit submission when an option is active.
    if (this.loadingOptions() || this.autocompleteTrigger().panelOpen) {
      event.preventDefault();
    }
  }

  onSearchInput(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const hadSelection = this.selectedId() !== null;
    this.resolveSubscription?.unsubscribe();
    this.searchText.set(inputElement.value);
    this.selectedId.set(null);
    this.pendingResolveId = null;
    this.lastEmittedValue = null;
    this.onChange(null);
    if (hadSelection) this.selectedOptionChange.emit(null);
    this.loadOptions(toEntitySelectQuery(inputElement.value), true);
  }

  selectOption(option: DropdownOption | symbol): void {
    if (typeof option === 'symbol') {
      const page = this.optionPage() + (option === NEXT_OPTION_PAGE ? 1 : -1);
      this.loadOptions({ ...this.optionQuery, page });
      queueMicrotask(() => this.autocompleteTrigger().openPanel());
      return;
    }

    this.resolveSubscription?.unsubscribe();
    this.labelOptions.remember(this.source(), [option]);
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
  readonly displayOption = (value: DropdownOption | string | symbol | null): string => {
    if (typeof value === 'symbol') return this.searchText();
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

  private loadOptions(
    query: EntitySelectQuery = { per_page: DEFAULT_PAGE_SIZE },
    debounce = false,
  ): void {
    // Stop the old request immediately. Only the new search waits for typing to settle.
    this.requestSubscription?.unsubscribe();
    this.optionQuery = query;
    this.options.set([]);
    this.loadingOptions.set(true);
    const request = debounce
      ? timer(300).pipe(switchMap(() => this.source()(query)))
      : this.source()(query);
    this.requestSubscription = request
      .pipe(finalize(() => this.loadingOptions.set(false)))
      .subscribe({
        next: (page) => {
          const actualPage = page?.pagination.current_page ?? 1;
          this.optionPage.set(actualPage);
          // Stop at the returned page if an older source omits page support.
          this.optionLastPage.set(actualPage === (query.page ?? 1) ? page?.pagination.last_page ?? 1 : 1);
          const items = page?.items ?? [];
          this.labelOptions.remember(this.source(), items);
          this.options.set(items);
          this.applyPendingSelection(items);
        },
        // A failed lookup (tunnel hiccup, 502, renewal race) must not surface
        // as the global "Something went wrong." toast — the picker just shows
        // an empty option list until the next keystroke re-queries.
        error: () => {
          this.optionPage.set(1);
          this.optionLastPage.set(1);
          this.options.set([]);
        },
      });
  }

  /** Resolve through the feed's existing ID endpoint, with shared request/label caching. */
  private resolveSelectedLabel(id: number): void {
    this.resolvingLabel.set(true);
    this.resolveSubscription = this.labelOptions
      .resolve(this.source(), id)
      .pipe(finalize(() => this.resolvingLabel.set(false)))
      .subscribe({
        next: (option) => {
          // A late response must not overwrite a newer choice or an in-progress search.
          if (this.pendingResolveId !== id) return;
          if (option?.id === id) this.applyPendingSelection([option]);
          else this.searchText.set(`#${id}`);
        },
        error: () => {
          if (this.pendingResolveId === id) this.searchText.set(`#${id}`);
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
}

function toEntitySelectQuery(searchText: string): EntitySelectQuery {
  const search = searchText.trim();
  return search ? { search, per_page: DEFAULT_PAGE_SIZE } : { per_page: DEFAULT_PAGE_SIZE };
}
