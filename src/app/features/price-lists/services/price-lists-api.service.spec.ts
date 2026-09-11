import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PriceListsApiService } from './price-lists-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('PriceListsApiService', () => {
  let service: PriceListsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PriceListsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the two prefixed paths and their nested collections', () => {
    service.listPriceLists().subscribe();
    expectOne('/price-lists', 'GET').flush(page());

    service.priceListItems(4).subscribe();
    expectOne('/price-lists/4/items', 'GET').flush(page());

    service.deletePriceListItem(4, 9).subscribe();
    expectOne('/price-lists/4/items/9', 'DELETE').flush(envelope(null));

    service.listUserGroups().subscribe();
    expectOne('/user-groups', 'GET').flush(page());

    service.userGroupMembers(2).subscribe();
    expectOne('/user-groups/2/members', 'GET').flush(page());

    service.removeUserGroupMember(2, 77).subscribe();
    expectOne('/user-groups/2/members/77', 'DELETE').flush(envelope(null));
  });

  it('sends only the filters each index whitelists', () => {
    service
      .listPriceLists({ search: 'wholesale', userGroupId: 2, currencyId: 3, isActive: 1 })
      .subscribe();

    const request = expectOne('/price-lists', 'GET');
    const params = request.request.params;
    expect(params.get('search')).toBe('wholesale');
    expect(params.get('userGroupId')).toBe('2');
    expect(params.get('currencyId')).toBe('3');
    expect(params.get('isActive')).toBe('1');
    expect(params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());

    service.listUserGroups({ search: 'trade', isDefault: 0 }).subscribe();
    const groupParams = expectOne('/user-groups', 'GET').request.params;
    expect(groupParams.get('search')).toBe('trade');
    expect(groupParams.get('isDefault')).toBe('0');
    expect(groupParams.has('currencyId')).toBe(false);

    http.match(() => true).forEach((r) => r.flush(page()));
  });

  /**
   * `syncItems` replaces the set, so the payload has to be the complete list.
   * The service does not merge or diff anything.
   */
  it('posts the complete item set to the sync endpoint', () => {
    service
      .syncPriceListItems(4, {
        items: [
          { variant_id: 11, price: '9.50', min_quantity: 10 },
          { variant_id: 12, price: '8.00' },
        ],
      })
      .subscribe();

    const body = expectOne('/price-lists/4/items', 'POST').request.body as {
      items: unknown[];
    };
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toEqual({ variant_id: 11, price: '9.50', min_quantity: 10 });
  });

  /** Prices go out as strings, never as numbers, so no float touches money. */
  it('keeps item prices as strings', () => {
    service.syncPriceListItems(4, { items: [{ variant_id: 11, price: '19.99' }] }).subscribe();

    const body = expectOne('/price-lists/4/items', 'POST').request.body as {
      items: { price: unknown }[];
    };
    expect(typeof body.items[0]?.price).toBe('string');
  });

  it('adds members as an array under user_ids', () => {
    service.addUserGroupMembers(2, [5, 6]).subscribe();

    const body = expectOne('/user-groups/2/members', 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['user_ids']).toEqual([5, 6]);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('never sends tenant_id on either create', () => {
    service.createPriceList({ name: 'Trade', currency_id: 3, user_group_id: null }).subscribe();
    const listBody = expectOne('/price-lists', 'POST').request.body as Record<string, unknown>;
    expect(Object.keys(listBody)).not.toContain('tenant_id');
    // A null group is meaningful: the list applies to everyone.
    expect(listBody['user_group_id']).toBeNull();

    service.createUserGroup({ name: 'Trade buyers' }).subscribe();
    const groupBody = expectOne('/user-groups', 'POST').request.body as Record<string, unknown>;
    expect(Object.keys(groupBody)).not.toContain('tenant_id');

    http.match(() => true).forEach((r) => r.flush(envelope(null)));
  });

  it('projects the group list into picker options', () => {
    let options: readonly { id: number; name: string }[] = [];
    service.userGroupOptionsSource({ search: 'tr' }).subscribe((result) => {
      options = result?.items ?? [];
    });

    const request = expectOne('/user-groups', 'GET');
    expect(request.request.params.get('search')).toBe('tr');
    request.flush(
      envelope({
        data: [group()],
        pagination: { current_page: 1, per_page: 50, total: 1, last_page: 1, from: 1, to: 1 },
      }),
    );

    expect(options).toEqual([{ id: 2, name: 'Trade buyers' }]);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    data: [],
    pagination: { current_page: 1, per_page: 15, total: 0, last_page: 1, from: null, to: null },
  });
}

function group() {
  return {
    id: 2,
    tenant_id: 1,
    name: 'Trade buyers',
    description: null,
    is_default: false,
    created_at: null,
    updated_at: null,
  };
}
