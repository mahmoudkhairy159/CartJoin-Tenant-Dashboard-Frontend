import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  SHIPPING_REGION_TYPES,
  ShippingRegionType,
  ShippingZone,
  ShippingZonePayload,
  ShippingZoneRegionPayload,
} from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { GeoLookupService } from '../../../geo/services/geo-lookup.service';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_ZONE_PERMISSIONS } from '../../shipping.permissions';
import { regionTypeLabels } from '../shipping-views';

/** One chosen region, with the label the picker resolved for it. */
interface SelectedRegion extends ShippingZoneRegionPayload {
  label: string;
}

/**
 * Create or edit a shipping zone.
 *
 * **Regions replace rather than merge.** `regions` is `sometimes` on both
 * create and update, and the service rewrites the whole set from whatever
 * arrives — so the form submits the complete list once the operator has
 * touched it, and omits the key entirely otherwise, which leaves the stored
 * regions alone.
 *
 * The picker is add-then-list rather than a repeating row, because the
 * geography feed depends on the level chosen: one type select and one picker
 * that switches sources beats three parallel controls per row.
 */
@Component({
  selector: 'app-shipping-zone-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './shipping-zone-form.component.html',
  styleUrl: './shipping-zone-form.component.scss',
})
export class ShippingZoneFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly geo = inject(GeoLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_ZONE_PERMISSIONS;
  readonly regionTypes = SHIPPING_REGION_TYPES;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly zoneId = signal<number | null>(null);
  readonly regions = signal<readonly SelectedRegion[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** Stays false until the operator touches the list, so an untouched edit omits `regions`. */
  private readonly regionsTouched = signal(false);

  readonly isCreateMode = computed(() => this.zoneId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'shippingZones.form.createTitle' : 'shippingZones.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => regionTypeLabels(this.i18n));

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    is_active: this.fb.control(true),
    sort_order: this.fb.control<number | null>(null),
  });

  /** The level the "add region" picker is currently offering. */
  readonly regionType = new FormControl<ShippingRegionType>('country', { nonNullable: true });
  readonly regionPick = new FormControl<number | null>(null);

  /** Switching level must reset the picker, so it doubles as its reload token. */
  readonly regionSource = (query: { search?: string; per_page: number }) => {
    const level = this.regionType.value;
    const params = { search: query.search, per_page: query.per_page };
    return level === 'country'
      ? this.geo.countries(params)
      : level === 'state'
        ? this.geo.states(params)
        : this.geo.cities(params);
  };

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.zoneId.set(id);
      if (id === null) {
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.regionsTouched();
  }

  changeRegionType(): void {
    this.regionPick.setValue(null);
  }

  /** Adds the picked record, ignoring one that is already in the list. */
  addRegion(option: DropdownOption | null): void {
    if (!option) {
      return;
    }

    const type = this.regionType.value;
    const exists = this.regions().some(
      (region) => region.regionable_type === type && region.regionable_id === option.id,
    );
    if (!exists) {
      this.regions.update((current) => [
        ...current,
        { regionable_type: type, regionable_id: option.id, label: option.name },
      ]);
      this.regionsTouched.set(true);
    }

    this.regionPick.setValue(null);
  }

  removeRegion(index: number): void {
    this.regions.update((current) => current.filter((_, position) => position !== index));
    this.regionsTouched.set(true);
  }

  reload(): void {
    const id = this.zoneId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/shipping-zones']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.zoneId();

    // Sending `regions` replaces the stored set. On create the list is always
    // authoritative; on edit it is sent only once the operator has changed it,
    // so an untouched save cannot silently empty a zone.
    const includeRegions = id === null || this.regionsTouched();
    const payload: ShippingZonePayload = {
      name: raw.name,
      is_active: raw.is_active,
      ...(raw.sort_order === null ? {} : { sort_order: raw.sort_order }),
      ...(includeRegions
        ? {
            regions: this.regions().map(({ regionable_type, regionable_id }) => ({
              regionable_type,
              regionable_id,
            })),
          }
        : {}),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createZone(payload, formWriteOptions())
        : this.api.updateZone(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.regionsTouched.set(false);
        this.toast.success(
          id === null ? 'shippingZones.form.created' : 'shippingZones.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showZone(id)
      .pipe(
        tap((zone) => {
          if (!zone) {
            this.status.set('not-found');
            return;
          }
          this.patch(zone);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(zone: ShippingZone): void {
    this.form.patchValue({
      name: zone.name,
      is_active: zone.is_active,
      sort_order: zone.sort_order,
    });

    // `regionable` is only present when the backend eager-loaded it; without a
    // label the id is the honest thing to show rather than a guessed name.
    this.regions.set(
      (zone.regions ?? []).map((region) => ({
        regionable_type: toRegionType(region.regionable_type),
        regionable_id: region.regionable_id,
        label: region.regionable?.name ?? `#${region.regionable_id}`,
      })),
    );
    this.regionsTouched.set(false);
    this.form.markAsPristine();
  }
}

/**
 * The API stores the morph alias, and the request rules accept only the three
 * below. Anything else is data this form cannot round-trip, so it falls back to
 * `country` rather than sending a value the backend would reject.
 */
function toRegionType(value: string): ShippingRegionType {
  return (SHIPPING_REGION_TYPES as readonly string[]).includes(value)
    ? (value as ShippingRegionType)
    : 'country';
}
