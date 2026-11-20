import { I18nService } from '@core/i18n/i18n.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ConfigValueType } from '@domain/enums/config-value-type';
import {
  TenantSettings,
  isShippingOriginKey,
  tenantSettingRows,
  tenantSettingsDiff,
} from '@domain/models/tenant-setting.model';
import { StoreSettingsApiService } from './store-settings-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('StoreSettingsApiService', () => {
  let service: StoreSettingsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => "en" } },
      ],
    });
    service = TestBed.inject(StoreSettingsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** A singleton: no `{id}`, because the tenant is a JWT claim. */
  it('reads and writes the one unaddressed settings resource', () => {
    service.show().subscribe();
    http
      .expectOne((r) => r.url === apiUrl('settings') && r.method === 'GET')
      .flush(envelope(settings()));

    let completed = false;
    service.update({ return_window_days: 21 }).subscribe(() => {
      completed = true;
    });
    const write = http.expectOne((r) => r.url === apiUrl('settings') && r.method === 'PUT');
    expect(write.request.body).toEqual({ return_window_days: 21 });
    expect(write.request.body).not.toHaveProperty('tenant_id');

    // `PUT` answers a message with no `data`; that is a success, not a failure.
    write.flush({ success: true, statusCode: 200, message: 'Updated' });
    expect(completed).toBe(true);
  });

  /** JSON, not a download — and the shape the platform's import accepts. */
  it('reads the export snapshot as JSON', () => {
    service.export().subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('settings/export'));
    expect(request.request.responseType).toBe('json');
    request.flush(
      envelope({
        version: 1,
        exported_at: '2026-09-12T00:00:00+00:00',
        source_tenant_id: 3,
        settings: { return_window_days: 14 },
      }),
    );
  });
});

describe('tenant settings model', () => {
  /** The screen renders whatever the server describes, in its order. */
  it('flattens the self-describing map into rows', () => {
    const rows = tenantSettingRows(settings());

    expect(rows.map((row) => row.key)).toEqual([
      'timezone',
      'return_window_days',
      'allow_guest_checkout',
      'vendor_product_auto_publish',
    ]);
    expect(rows[0]?.writable).toBe(false);
  });

  /**
   * The reason this spec exists: an empty payload is a 422, and a
   * non-writable key is refused **by name** — so the diff carries only
   * writable keys that actually changed.
   */
  it('sends only changed writable keys', () => {
    const diff = tenantSettingsDiff(settings(), {
      // unchanged
      return_window_days: 14,
      // changed
      allow_guest_checkout: true,
      // changed but not writable
      vendor_product_auto_publish: true,
      // derived, not writable
      timezone: 'Africa/Cairo',
    });

    expect(diff).toEqual({ allow_guest_checkout: true });
  });

  /** A numeric string from an input must not read as a change. */
  it('treats a numeric string as equal to its number', () => {
    expect(tenantSettingsDiff(settings(), { return_window_days: '14' })).toEqual({});
  });

  /** `null` and `''` both mean "not set" for a nullable id. */
  it('treats an emptied field as unset rather than changed', () => {
    const current = settings();
    current.settings['currency_id'] = {
      value: null,
      type: ConfigValueType.NUMBER,
      display_name: 'Currency',
      writable: true,
    };

    expect(tenantSettingsDiff(current, { currency_id: '' })).toEqual({});
  });

  /** `ValidatesShippingOrigin` checks the trio together. */
  it('knows which keys belong to the shipping-origin unit', () => {
    expect(isShippingOriginKey('shipping_origin_state_id')).toBe(true);
    expect(isShippingOriginKey('currency_id')).toBe(false);
  });
});

function settings(): TenantSettings {
  return {
    tenant_id: 3,
    settings: {
      timezone: {
        value: 'UTC',
        type: ConfigValueType.STRING,
        display_name: 'Timezone (derived from shipping origin country)',
        writable: false,
      },
      return_window_days: {
        value: 14,
        type: ConfigValueType.NUMBER,
        display_name: 'Return Window (days)',
        writable: true,
      },
      allow_guest_checkout: {
        value: false,
        type: ConfigValueType.BOOLEAN,
        display_name: 'Allow Guest Checkout',
        writable: true,
      },
      vendor_product_auto_publish: {
        value: false,
        type: ConfigValueType.BOOLEAN,
        display_name: 'Vendor Product Auto-Publish',
        writable: false,
      },
    },
  };
}

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}
