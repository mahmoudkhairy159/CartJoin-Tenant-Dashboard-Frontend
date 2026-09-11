import { Injectable } from '@angular/core';

import { LatLng } from './geocoding.service';

/** One place suggestion, flattened for rendering in a `mat-autocomplete`. */
export interface PlaceSuggestion {
  placeId: string;
  description: string;
}

/**
 * Place search for the location picker.
 *
 * Deliberately does **not** use `google.maps.places.Autocomplete`, the legacy
 * widget. That widget injects its own `.pac-container` into `<body>` and paints
 * it outside our control: inside a CDK overlay it never becomes visible no
 * matter what z-index it is given, and it cannot be themed, RTL-corrected or
 * keyboard-navigated to the standard the rest of this app holds. It is also
 * deprecated.
 *
 * Instead this wraps `AutocompleteSuggestion` + `Place`, returning plain data
 * that the dialog renders through Angular Material — the same shape
 * `entity-select` uses for its remote options.
 *
 * Requires {@link GoogleMapsLoader.load} to have resolved `true` first.
 */
@Injectable({ providedIn: 'root' })
export class PlacesSearchService {
  /**
   * A session token groups the keystrokes of one search with the place lookup
   * that follows, so Google bills the pair once instead of per request. It is
   * discarded after each resolved selection.
   */
  private sessionToken: google.maps.places.AutocompleteSessionToken | null = null;

  async search(input: string, language: string): Promise<readonly PlaceSuggestion[]> {
    const query = input.trim();
    if (!query) {
      return [];
    }

    this.sessionToken ??= new google.maps.places.AutocompleteSessionToken();

    try {
      const { suggestions } =
        await google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          language,
          sessionToken: this.sessionToken,
        });

      return suggestions
        .map((suggestion) => suggestion.placePrediction)
        .filter((prediction): prediction is google.maps.places.PlacePrediction => !!prediction)
        .map((prediction) => ({
          placeId: prediction.placeId,
          description: prediction.text.toString(),
        }));
    } catch {
      // A quota or network failure must not break the dialog — the operator
      // can still place the pin by hand.
      return [];
    }
  }

  /** Resolves a chosen suggestion to coordinates, then ends the billing session. */
  async resolve(placeId: string): Promise<LatLng | null> {
    try {
      const place = new google.maps.places.Place({ id: placeId });
      await place.fetchFields({ fields: ['location'] });

      const location = place.location;
      return location ? { latitude: location.lat(), longitude: location.lng() } : null;
    } catch {
      return null;
    } finally {
      this.sessionToken = null;
    }
  }
}
