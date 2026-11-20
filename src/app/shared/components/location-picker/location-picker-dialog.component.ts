import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { DecimalPipe } from '@angular/common';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { TranslatePipe } from '@ngx-translate/core';

import { GeocodedAddresses, GeocodingService, LatLng } from '@core/maps/geocoding.service';
import { GoogleMapsLoader } from '@core/maps/google-maps-loader.service';
import { PlaceSuggestion, PlacesSearchService } from '@core/maps/places-search.service';

export interface LocationPickerDialogData {
  /** Where to open the map; omitted for a branch with no coordinates yet. */
  initial: LatLng | null;
  /** Locales to reverse-geocode into, in the order the form declares them. */
  locales: readonly string[];
  /**
   * Which of those locales to show in the preview. The operator reads the
   * dialog in the UI language, so an Arabic UI must not preview an English
   * address just because `en` happens to be declared first.
   */
  previewLocale: string;
}

export interface LocationPickerResult extends LatLng {
  /** Reverse-geocoded street address per locale; may be empty. */
  addresses: GeocodedAddresses;
}

/** Cairo — a sensible default view for a platform whose tenants are Egyptian. */
const DEFAULT_CENTER = { lat: 30.0444, lng: 31.2357 };
const DEFAULT_ZOOM = 11;
const PICKED_ZOOM = 15;

/**
 * Map dialog for choosing a branch's coordinates.
 *
 * Ported from Tagus's `create-dialog-box` chrome (title row + close button,
 * body, right-aligned `gray` cancel / `tagus` confirm pair), the same shell
 * `confirm-dialog` and `import-dialog` use.
 *
 * Nothing is written back until **Confirm location** — clicking around the map
 * only moves the local marker, so a mis-click costs nothing.
 */
@Component({
  selector: 'app-location-picker-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    GoogleMap,
    MapMarker,
    MatAutocompleteModule,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
  ],
  template: `
    <div class="create-dialog-box app-dialog location-picker-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">
          <i class="ri-map-pin-line" aria-hidden="true"></i>
          {{ 'locationPicker.title' | translate }}
        </h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="cancel()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        @if (status() === 'ready') {
          <div class="location-picker-dialog__search">
            <i class="ri-search-line" aria-hidden="true"></i>
            <input
              type="search"
              id="location-picker-search"
              [value]="searchText()"
              [attr.aria-label]="'locationPicker.searchLabel' | translate"
              [placeholder]="'locationPicker.searchPlaceholder' | translate"
              [matAutocomplete]="placesAuto"
              (input)="onSearchInput($event)"
            />
            @if (searching()) {
              <mat-spinner class="location-picker-dialog__search-spinner" diameter="18" />
            }

            <mat-autocomplete
              #placesAuto="matAutocomplete"
              [displayWith]="suggestionLabel"
              (optionSelected)="selectSuggestion($event.option.value)"
            >
              @if (!searching() && searchText().trim() && suggestions().length === 0) {
                <mat-option disabled>{{ 'locationPicker.noMatches' | translate }}</mat-option>
              }
              @for (suggestion of suggestions(); track suggestion.placeId) {
                <mat-option [value]="suggestion">
                  <bdi dir="auto">{{ suggestion.description }}</bdi>
                </mat-option>
              }
            </mat-autocomplete>
          </div>

          <google-map
            height="420px"
            width="100%"
            [center]="center()"
            [zoom]="zoom()"
            [options]="mapOptions"
            (mapClick)="pick($event)"
          >
            @if (marker(); as position) {
              <!-- Draggable as well as click-to-place: nudging a pin a few
                   metres is the common correction, and re-clicking overshoots. -->
              <map-marker
                [position]="position"
                [options]="markerOptions"
                (mapDragend)="pick($event)"
              />
            }
          </google-map>

          <div class="location-picker-dialog__hint" aria-live="polite">
            @if (marker(); as position) {
              <!-- Preview what will be written, so Confirm is not a blind step. -->
              @if (previewAddress(); as preview) {
                <p class="location-picker-dialog__address">
                  <i class="ri-map-pin-2-line" aria-hidden="true"></i>
                  <bdi dir="auto">{{ preview }}</bdi>
                </p>
              } @else if (previewing()) {
                <p class="location-picker-dialog__address">
                  {{ 'locationPicker.resolving' | translate }}
                </p>
              }
              <p class="location-picker-dialog__coords">
                <bdi dir="ltr"
                  >{{ position.lat | number: '1.0-7' }}, {{ position.lng | number: '1.0-7' }}</bdi
                >
              </p>
            } @else {
              <p class="mb-0">{{ 'locationPicker.clickToSelect' | translate }}</p>
            }
          </div>
        } @else if (status() === 'loading') {
          <p class="location-picker-dialog__state">{{ 'locationPicker.loading' | translate }}</p>
        } @else {
          <!-- No key, or the SDK failed to load. The dialog stays usable:
               the operator types the pair and Confirm behaves identically,
               so a missing key never blocks creating a branch. -->
          <p class="location-picker-dialog__state" role="alert">
            {{
              (status() === 'unconfigured'
                ? 'locationPicker.keyMissingLong'
                : 'locationPicker.unavailable'
              ) | translate
            }}
          </p>

          <div class="location-picker-dialog__manual row" data-testid="location-picker-manual">
            <div class="col-6">
              <label class="location-picker-dialog__manual-label" for="location-picker-lat">
                {{ 'locationPicker.latitude' | translate }}
              </label>
              <input
                id="location-picker-lat"
                class="location-picker-dialog__manual-input"
                type="number"
                step="any"
                min="-90"
                max="90"
                [value]="marker()?.lat ?? ''"
                (input)="setManual('lat', $event)"
              />
            </div>
            <div class="col-6">
              <label class="location-picker-dialog__manual-label" for="location-picker-lng">
                {{ 'locationPicker.longitude' | translate }}
              </label>
              <input
                id="location-picker-lng"
                class="location-picker-dialog__manual-input"
                type="number"
                step="any"
                min="-180"
                max="180"
                [value]="marker()?.lng ?? ''"
                (input)="setManual('lng', $event)"
              />
            </div>
          </div>
        }
      </div>

      <div mat-dialog-actions class="d-flex justify-content-end">
        <button
          mat-flat-button
          type="button"
          class="action-button app-pressable action-button--secondary small gray"
          (click)="cancel()"
        >
          {{ 'actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          type="button"
          class="action-button app-pressable action-button--primary small tagus"
          data-testid="confirm-location"
          [disabled]="!marker() || confirming()"
          (click)="confirm()"
        >
          {{ 'locationPicker.confirm' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .location-picker-dialog__search {
      position: relative;
      margin-bottom: 14px;
    }

    .location-picker-dialog__search i {
      position: absolute;
      top: 50%;
      inset-inline-start: 13px;
      transform: translateY(-50%);
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-base);
      line-height: 1;
    }

    .location-picker-dialog__search input {
      width: 100%;
      height: 41px;
      padding-inline: 38px 14px;
      background-color: var(--appSurfaceColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: 8px;
      color: var(--blackColor);
      font-size: var(--cj-text-md);
      outline: 0;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .location-picker-dialog__search input:focus-visible {
      border-color: var(--heraBlueColor);
    }

    .location-picker-dialog__search-spinner {
      position: absolute;
      top: 50%;
      inset-inline-end: 13px;
      transform: translateY(-50%);
    }

    .location-picker-dialog__manual {
      margin-top: 4px;
    }

    .location-picker-dialog__manual-label {
      display: block;
      margin-bottom: 6px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-xs);
    }

    .location-picker-dialog__manual-input {
      width: 100%;
      height: 41px;
      padding-inline: 12px;
      background-color: var(--appSurfaceColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: 8px;
      color: var(--blackColor);
      font-size: var(--cj-text-md);
      outline: 0;
    }

    :host-context(body.dark-theme) .location-picker-dialog__manual-input {
      background-color: var(--appElevatedSurfaceColor);
      border-color: var(--appControlBorderColor);
      color: var(--appHeadingColor);
    }

    .location-picker-dialog__hint,
    .location-picker-dialog__state {
      margin: 12px 0 0;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
    }

    .location-picker-dialog__address {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 2px;
      color: var(--blackColor);
      font-weight: 500;
    }

    .location-picker-dialog__address i {
      flex: 0 0 auto;
      color: var(--dangerColor);
      font-size: var(--cj-text-md);
    }

    .location-picker-dialog__coords {
      margin: 0;
      font-size: var(--cj-text-xs);
      opacity: 0.75;
    }

    :host-context(body.dark-theme) .location-picker-dialog__address {
      color: var(--appHeadingColor);
    }

    :host-context(body.dark-theme) .location-picker-dialog__search input {
      background-color: var(--appElevatedSurfaceColor);
      border-color: var(--appControlBorderColor);
      color: var(--appHeadingColor);
    }
  `,
})
export class LocationPickerDialogComponent implements OnDestroy {
  private readonly dialogRef =
    inject<MatDialogRef<LocationPickerDialogComponent, LocationPickerResult | undefined>>(
      MatDialogRef,
    );
  private readonly loader = inject(GoogleMapsLoader);
  private readonly geocoding = inject(GeocodingService);
  private readonly places = inject(PlacesSearchService);

  readonly data = inject<LocationPickerDialogData>(MAT_DIALOG_DATA);

  readonly status = signal<'loading' | 'ready' | 'error' | 'unconfigured'>('loading');
  readonly confirming = signal(false);
  readonly marker = signal<google.maps.LatLngLiteral | null>(
    this.data.initial
      ? { lat: this.data.initial.latitude, lng: this.data.initial.longitude }
      : null,
  );

  readonly center = computed(() => this.marker() ?? DEFAULT_CENTER);
  readonly zoom = signal(this.data.initial ? PICKED_ZOOM : DEFAULT_ZOOM);

  readonly searchText = signal('');
  readonly suggestions = signal<readonly PlaceSuggestion[]>([]);
  readonly searching = signal(false);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchToken = 0;

  /** Address shown under the map for the current pin; null until resolved. */
  readonly previewAddress = signal<string | null>(null);
  readonly previewing = signal(false);
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private previewToken = 0;

  readonly markerOptions: google.maps.MarkerOptions = { draggable: true };

  readonly mapOptions: google.maps.MapOptions = {
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
  };

  constructor() {
    void this.loader.load().then((ready) => {
      this.status.set(ready ? 'ready' : this.loader.isConfigured ? 'error' : 'unconfigured');
      if (ready) {
        // An existing branch opens with its pin already placed; resolve what
        // it points at rather than leaving the preview blank until it moves.
        if (this.marker()) {
          this.schedulePreview();
        }
      }
    });
  }

  pick(event: google.maps.MapMouseEvent): void {
    const position = event.latLng;
    if (!position) {
      return;
    }

    this.marker.set({ lat: position.lat(), lng: position.lng() });
    this.schedulePreview();
  }

  /**
   * Debounced so dragging a pin across the map costs one Geocoding call, not
   * one per frame. Only the newest request may write the result.
   */
  private schedulePreview(): void {
    if (this.status() !== 'ready') {
      return;
    }

    this.previewAddress.set(null);
    this.previewing.set(true);

    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
    }

    const token = ++this.previewToken;
    this.previewTimer = setTimeout(() => {
      this.previewTimer = null;
      const position = this.marker();
      if (!position) {
        this.previewing.set(false);
        return;
      }

      const locale = this.data.previewLocale;
      void this.geocoding
        .reverseGeocode({ latitude: position.lat, longitude: position.lng }, [locale])
        .then((addresses) => {
          if (token !== this.previewToken) {
            return;
          }
          this.previewAddress.set(addresses[locale] ?? null);
          this.previewing.set(false);
        });
    }, 400);
  }

  async confirm(): Promise<void> {
    const position = this.marker();
    if (!position || this.confirming()) {
      return;
    }

    this.confirming.set(true);

    const point: LatLng = { latitude: position.lat, longitude: position.lng };
    // Coordinates are the contract; the addresses are a convenience. If
    // geocoding fails — or the SDK never loaded — the operator still keeps
    // the point they set.
    const addresses =
      this.status() === 'ready'
        ? await this.geocoding.reverseGeocode(point, this.data.locales)
        : {};

    this.dialogRef.close({ ...point, addresses });
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  ngOnDestroy(): void {
    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
    }
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
  }

  /** No-map fallback: each coordinate typed independently. */
  setManual(bound: 'lat' | 'lng', event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const parsed = raw === '' ? null : Number(raw);

    if (parsed === null || !Number.isFinite(parsed)) {
      // Half a coordinate is not a location — clear the pair so Confirm
      // stays disabled rather than submitting a partial point.
      this.marker.set(null);
      return;
    }

    const current = this.marker();
    this.marker.set({
      lat: bound === 'lat' ? parsed : (current?.lat ?? 0),
      lng: bound === 'lng' ? parsed : (current?.lng ?? 0),
    });
  }

  /** Debounced place lookup; the newest keystroke wins. */
  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);

    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }

    if (!value.trim()) {
      this.suggestions.set([]);
      this.searching.set(false);
      return;
    }

    this.searching.set(true);
    const token = ++this.searchToken;

    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      void this.places.search(value, this.data.previewLocale).then((results) => {
        if (token !== this.searchToken) {
          return;
        }
        this.suggestions.set(results);
        this.searching.set(false);
      });
    }, 300);
  }

  /** `mat-autocomplete` writes the chosen option back into the input. */
  suggestionLabel(suggestion: PlaceSuggestion | null): string {
    return suggestion?.description ?? '';
  }

  selectSuggestion(suggestion: PlaceSuggestion): void {
    this.searchText.set(suggestion.description);

    void this.places.resolve(suggestion.placeId).then((point) => {
      if (!point) {
        return;
      }
      this.marker.set({ lat: point.latitude, lng: point.longitude });
      this.zoom.set(PICKED_ZOOM);
      this.schedulePreview();
    });
  }
}
