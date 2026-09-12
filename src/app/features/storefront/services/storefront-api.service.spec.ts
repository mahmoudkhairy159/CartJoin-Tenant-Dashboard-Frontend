import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  HomeConfig,
  pruneSection,
  sectionUsesCategory,
  sectionUsesLimit,
  sectionUsesPlacement,
} from '@domain/models/storefront.model';
import { StorefrontApiService } from './storefront-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('StorefrontApiService', () => {
  let service: StorefrontApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StorefrontApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Both resources are singletons: no id anywhere, no tenant scope. */
  it('reads and writes the settings singleton without an id', () => {
    service.showSettings().subscribe();
    const read = expectOne('/storefront/settings', 'GET');
    expect(read.request.params.has('tenantId')).toBe(false);
    expect(read.request.headers.has('X-Tenant-ID')).toBe(false);
    read.flush(envelope({ maintenance_mode: false }));

    service.updateSettings({ maintenance_mode: true }).subscribe();
    const write = expectOne('/storefront/settings', 'PUT');
    expect((write.request.body as Record<string, unknown>)['maintenance_mode']).toBe(true);
    expect(Object.keys(write.request.body as Record<string, unknown>)).not.toContain('tenant_id');
  });

  /**
   * The reason this spec exists. Both home-config routes wrap the payload in
   * `{home_config: …}`, which the service unwraps so components see the config.
   */
  it('unwraps the home_config envelope both ways', () => {
    let config: HomeConfig | undefined;
    service.showHomeConfig().subscribe((value) => (config = value));

    expectOne('/storefront/home-config', 'GET').flush(
      envelope({ home_config: { sections: [{ type: 'featured_products', limit: 8 }] } }),
    );
    expect(config?.sections?.length).toBe(1);

    service.updateHomeConfig({ home_config: { sections: [] } }).subscribe();
    const write = expectOne('/storefront/home-config', 'PUT');
    expect(write.request.body).toEqual({ home_config: { sections: [] } });
  });

  /** A null `home_config` is a real answer: the store has no layout yet. */
  it('treats an absent home_config as no layout', () => {
    let config: HomeConfig | undefined = { sections: [] };
    service.showHomeConfig().subscribe((value) => (config = value));

    expectOne('/storefront/home-config', 'GET').flush(envelope({ home_config: null }));
    expect(config).toBeUndefined();
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('home section rules', () => {
  /** The validation is a flat whitelist; which fields matter depends on type. */
  it('knows which fields each section type uses', () => {
    expect(sectionUsesPlacement('banner_placement')).toBe(true);
    expect(sectionUsesPlacement('featured_products')).toBe(false);

    expect(sectionUsesCategory('featured_category')).toBe(true);
    expect(sectionUsesCategory('banner_placement')).toBe(false);

    expect(sectionUsesLimit('featured_products')).toBe(true);
    expect(sectionUsesLimit('featured_category')).toBe(true);
    expect(sectionUsesLimit('banner_placement')).toBe(false);
  });

  /**
   * The API would store a stray key — nothing rejects it — so the client
   * prunes, or the next editor inherits a value the storefront ignores.
   */
  it('drops the keys a section type does not use', () => {
    expect(
      pruneSection({
        type: 'featured_products',
        category_id: 3,
        placement: 'hero',
        limit: 8,
        label: 'New in',
      }),
    ).toEqual({ type: 'featured_products', limit: 8, label: 'New in' });

    expect(pruneSection({ type: 'banner_placement', placement: 'hero', limit: 8 })).toEqual({
      type: 'banner_placement',
      placement: 'hero',
    });
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}
