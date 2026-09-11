import { Injectable, signal } from '@angular/core';

import { environment } from '../../../environments/environment';

/** Libraries the branch location picker needs beyond the base SDK. */
const MAPS_LIBRARIES = ['places', 'geocoding'] as const;
const SCRIPT_ID = 'google-maps-sdk';

export type GoogleMapsStatus = 'unconfigured' | 'idle' | 'loading' | 'ready' | 'error';

/**
 * Loads the Google Maps JavaScript SDK once, on demand.
 *
 * The SDK is *not* bundled and *not* loaded at bootstrap: it is a third-party
 * script on a metered key, and only two screens use it. The first component
 * that needs a map calls {@link load}; every later caller shares the same
 * promise.
 *
 * When `googleMapsApiKey` is blank the status is `unconfigured` and no request
 * is made — callers fall back to plain coordinate inputs rather than showing a
 * broken map or a Google billing watermark.
 */
@Injectable({ providedIn: 'root' })
export class GoogleMapsLoader {
  private readonly state = signal<GoogleMapsStatus>(
    environment.googleMapsApiKey ? 'idle' : 'unconfigured',
  );
  private pending: Promise<boolean> | null = null;

  readonly status = this.state.asReadonly();

  get isConfigured(): boolean {
    return Boolean(environment.googleMapsApiKey);
  }

  /** Resolves `true` once `google.maps` is usable, `false` if it can never be. */
  load(): Promise<boolean> {
    if (!this.isConfigured) {
      return Promise.resolve(false);
    }

    if (this.state() === 'ready') {
      return Promise.resolve(true);
    }

    this.pending ??= this.injectScript();
    return this.pending;
  }

  private injectScript(): Promise<boolean> {
    this.state.set('loading');

    return new Promise<boolean>((resolve) => {
      const existing = document.getElementById(SCRIPT_ID);
      if (existing) {
        existing.addEventListener('load', () => resolve(this.settle('ready')));
        existing.addEventListener('error', () => resolve(this.settle('error')));
        return;
      }

      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.async = true;
      script.defer = true;
      script.src = this.scriptUrl();
      script.addEventListener('load', () => resolve(this.settle('ready')));
      script.addEventListener('error', () => {
        // A dead key, a blocked request, or an offline browser all land here.
        // The picker degrades instead of trapping the operator in a modal.
        this.pending = null;
        resolve(this.settle('error'));
      });

      document.head.appendChild(script);
    });
  }

  private scriptUrl(): string {
    const params = new URLSearchParams({
      key: environment.googleMapsApiKey,
      libraries: MAPS_LIBRARIES.join(','),
      v: 'weekly',
    });

    return `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
  }

  private settle(status: Extract<GoogleMapsStatus, 'ready' | 'error'>): boolean {
    this.state.set(status);
    return status === 'ready';
  }
}
