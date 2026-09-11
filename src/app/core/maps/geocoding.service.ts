import { Injectable } from '@angular/core';

/** A point on the map, in the shape the branch address payload uses. */
export interface LatLng {
  latitude: number;
  longitude: number;
}

/** A reverse-geocoded address, resolved once per supported locale. */
export type GeocodedAddresses = Partial<Record<string, string>>;

/**
 * Reverse-geocodes a dropped pin into a street address.
 *
 * The branch address is translatable, so a pin is geocoded **once per locale**
 * (`language=en`, `language=ar`) and both results are handed back. A locale
 * that Google cannot resolve is simply absent from the result rather than
 * falling back to another language's text — filling an Arabic field with
 * English would look like a save and read as a bug.
 *
 * Requires {@link GoogleMapsLoader.load} to have resolved `true` first.
 */
@Injectable({ providedIn: 'root' })
export class GeocodingService {
  async reverseGeocode(point: LatLng, locales: readonly string[]): Promise<GeocodedAddresses> {
    const results = await Promise.all(
      locales.map(async (locale) => [locale, await this.lookup(point, locale)] as const),
    );

    const resolved: GeocodedAddresses = {};
    for (const [locale, address] of results) {
      if (address !== null) {
        resolved[locale] = address;
      }
    }

    return resolved;
  }

  private async lookup(point: LatLng, locale: string): Promise<string | null> {
    // A Geocoder is constructed per call: `language` is fixed at construction,
    // so one shared instance could not serve both locales.
    const geocoder = new google.maps.Geocoder();

    try {
      const response = await geocoder.geocode({
        location: { lat: point.latitude, lng: point.longitude },
        language: locale,
      });

      return response.results[0]?.formatted_address ?? null;
    } catch {
      // ZERO_RESULTS is a normal answer for a pin in the sea; a quota error is
      // not, but neither should cost the operator the coordinates they picked.
      return null;
    }
  }
}
