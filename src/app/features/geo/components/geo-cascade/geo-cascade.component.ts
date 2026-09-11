import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { GeoLookupService } from '../../services/geo-lookup.service';

/**
 * The country → state → city picker every address screen shares.
 *
 * It lives with its feature rather than in `shared/` for the same reason a
 * tenant picker would: it is bound to this feature's API services and its
 * option cache. Consumers import it across features exactly as the branch list
 * already imports its own feature services.
 *
 * Render one, two or three levels by passing the corresponding controls; the
 * state and city levels are optional inputs, so a country-only picker is just
 * `[countryControl]`.
 *
 * Behaviour, all of it load-bearing:
 *
 * - **Changing a parent clears every level beneath it.** A city left over from
 *   the previous country is not merely stale — it is a payload the platform now
 *   rejects, and one it silently accepted before the correlated rules landed.
 *   Seeding an existing record does *not* clear anything: only a real change
 *   does, because `valueChanges` is the trigger and the seed is applied first.
 * - **A level with no parent is disabled on the `FormControl`**, not only in
 *   the view, so it cannot contribute a stale id to `getRawValue()` either.
 * - **Options refetch when the parent changes**, through `entity-select`'s
 *   `reloadToken`. Without it the state list would keep the previous country's
 *   options, which look plausible and are wrong.
 * - **Inactive rows are offered.** This surface manages them, and filtering
 *   them out would make a record whose parent was later deactivated
 *   un-editable: the picker could no longer resolve its stored id to a name.
 */
@Component({
  selector: 'app-geo-cascade',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, EntitySelectComponent],
  template: `
    <div class="row geo-cascade">
      <div class="col-lg-4 col-md-6" data-testid="geo-cascade-country">
        <app-entity-select
          [formControl]="countryControl()"
          [label]="labels().country"
          [placeholder]="labels().countryPlaceholder"
          [source]="countrySource"
          [required]="required()"
        />
      </div>

      @if (stateControl(); as state) {
        <div class="col-lg-4 col-md-6" data-testid="geo-cascade-state">
          <app-entity-select
            [formControl]="state"
            [label]="labels().state"
            [placeholder]="labels().statePlaceholder"
            [source]="stateSource"
            [reloadToken]="countryId()"
            [required]="required()"
          />
          @if (countryId() === null) {
            <p class="geo-cascade__hint">{{ 'geo.cascade.chooseCountryFirst' | translate }}</p>
          }
        </div>
      }

      @if (cityControl(); as city) {
        <div class="col-lg-4 col-md-6" data-testid="geo-cascade-city">
          <app-entity-select
            [formControl]="city"
            [label]="labels().city"
            [placeholder]="labels().cityPlaceholder"
            [source]="citySource"
            [reloadToken]="cityReloadToken()"
            [required]="required()"
          />
          @if (cityParentId() === null) {
            <p class="geo-cascade__hint">
              {{
                (stateControl() ? 'geo.cascade.chooseStateFirst' : 'geo.cascade.chooseCountryFirst')
                  | translate
              }}
            </p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .geo-cascade__hint {
      margin: 4px 0 0;
      color: var(--paragraphColor);
      font-size: 0.75rem;
    }
  `,
})
export class GeoCascadeComponent implements OnInit {
  private readonly lookup = inject(GeoLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  readonly countryControl = input.required<FormControl<number | null>>();
  readonly stateControl = input<FormControl<number | null> | null>(null);
  readonly cityControl = input<FormControl<number | null> | null>(null);
  readonly required = input(false);

  readonly labels = translatedComputed(() => ({
    country: this.i18n.instant('geo.cascade.country'),
    countryPlaceholder: this.i18n.instant('geo.cascade.countryPlaceholder'),
    state: this.i18n.instant('geo.cascade.state'),
    statePlaceholder: this.i18n.instant('geo.cascade.statePlaceholder'),
    city: this.i18n.instant('geo.cascade.city'),
    cityPlaceholder: this.i18n.instant('geo.cascade.cityPlaceholder'),
  }));

  private readonly countryValue = signal<number | null>(null);
  private readonly stateValue = signal<number | null>(null);

  readonly countryId = this.countryValue.asReadonly();
  readonly stateId = this.stateValue.asReadonly();

  /** The city level hangs off the state when there is one, else off the country. */
  readonly cityParentId = computed(() =>
    this.stateControl() ? this.stateValue() : this.countryValue(),
  );
  readonly cityReloadToken = computed(() => this.cityParentId());

  readonly countrySource: EntitySelectSource = (query) =>
    this.lookup.countries({ search: query.search, per_page: query.per_page });

  readonly stateSource: EntitySelectSource = (query) =>
    this.lookup.states({
      search: query.search,
      per_page: query.per_page,
      countryId: this.countryValue() ?? undefined,
    });

  readonly citySource: EntitySelectSource = (query) =>
    this.lookup.cities({
      search: query.search,
      per_page: query.per_page,
      stateId: this.stateControl() ? (this.stateValue() ?? undefined) : undefined,
      countryId: this.stateControl() ? undefined : (this.countryValue() ?? undefined),
    });

  ngOnInit(): void {
    const country = this.countryControl();
    const state = this.stateControl();
    const city = this.cityControl();

    // Seed from whatever the form was patched with, before subscribing — so
    // editing an existing record does not clear its own children.
    this.countryValue.set(country.value);
    this.stateValue.set(state?.value ?? null);
    this.syncEnabled();

    country.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.countryValue.set(value);

      // Clear the levels below only when the operator changed this one. A
      // programmatic `reset()` — the edit screen seeding a stored record —
      // leaves every control pristine, and clearing there would wipe the very
      // values being loaded before they were ever shown. A pick through the
      // picker marks the control dirty, which is exactly the case that must
      // cascade.
      if (country.dirty) {
        state?.setValue(null);
        if (!state) {
          city?.setValue(null);
        }
      }

      this.syncEnabled();
    });

    state?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.stateValue.set(value);

      if (state.dirty) {
        city?.setValue(null);
      }

      this.syncEnabled();
    });
  }

  private syncEnabled(): void {
    const state = this.stateControl();
    const city = this.cityControl();

    if (state) {
      setEnabled(state, this.countryValue() !== null);
    }

    if (city) {
      setEnabled(city, this.cityParentId() !== null);
    }
  }
}

/**
 * Disables on the control, not just in the view: a disabled control is excluded
 * from `value` and cannot carry a stale id into a payload.
 */
function setEnabled(control: FormControl<number | null>, enabled: boolean): void {
  if (control.parent?.disabled) {
    return;
  }

  if (enabled === control.enabled) {
    return;
  }

  if (enabled) {
    control.enable({ emitEvent: false });
  } else {
    control.disable({ emitEvent: false });
  }
}
