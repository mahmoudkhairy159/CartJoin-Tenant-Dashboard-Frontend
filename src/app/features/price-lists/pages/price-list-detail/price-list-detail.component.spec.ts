import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { PriceListItem } from '@domain/models/price-list.model';
import { PriceListDetailComponent } from './price-list-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('PriceListDetailComponent', () => {
  let fixture: ComponentFixture<PriceListDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [PriceListDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '3' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '3' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so the editing controls are never hidden by
    // a permission decision.
    signInAsOwner();
    fixture = TestBed.createComponent(PriceListDetailComponent);
  }

  /** The list and its items are two calls; both are issued per load. */
  function flushLoad(items: PriceListItem[] = [], headerRevision = 4, itemRevision = 4): void {
    http
      .expectOne((r) => r.url === apiUrl('/price-lists/3') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: priceList(headerRevision) });
    flushItemPage(1, items, itemRevision);
    fixture.detectChanges();
  }

  function flushItemPage(page: number, items: PriceListItem[], revision = 4): void {
    const request = http.expectOne((r) => r.url === apiUrl('/price-lists/3/items') && r.method === 'GET');
    expect(request.request.params.get('page')).toBe(String(page));
    expect(request.request.params.get('include_revision')).toBe('1');
    request.flush({
      success: true,
      statusCode: 200,
      data: {
        revision,
        page: {
          data: items,
          pagination: { total: 250, current_page: page, last_page: 10, per_page: 25, from: null, to: null },
        },
      },
    });
  }

  it('shows the loading block on first load', () => {
    setUp();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    flushLoad();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  /** Retrying or re-reading keeps the summary readable while it runs. */
  it('keeps the price list on screen while it refetches', () => {
    setUp();
    fixture.detectChanges();
    flushLoad();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.priceList()?.id).toBe(3);

    flushLoad();
    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  it('loads a page beyond the first 200 prices', () => {
    setUp();
    fixture.detectChanges();
    flushLoad();

    const component = fixture.componentInstance;
    component.changeItemsPage({ page: 9, per_page: 25 });
    flushItemPage(9, [item(201)]);

    expect(component.itemsPage()?.pagination.current_page).toBe(9);
    expect(component.items.at(0).controls.persisted.value?.id).toBe(201);
  });

  it('blocks edits until the item snapshot and list details share a revision', () => {
    setUp();
    fixture.detectChanges();
    flushLoad([item(1)], 4, 5);

    const component = fixture.componentInstance;
    expect(component.revisionMismatch()).toBe(true);
    expect(component.canEditItems()).toBe(false);
    component.addItem();
    component.saveItems();
    expect(component.items.length).toBe(1);
    http.expectNone((r) => r.method === 'POST');

    component.reload();
    flushLoad([item(1)], 5, 5);
    expect(component.revisionMismatch()).toBe(false);
    expect(component.canEditItems()).toBe(true);
  });

  it('advances its header revision after saving and ignores older header data', () => {
    setUp();
    fixture.detectChanges();
    flushLoad([item(1)]);

    const component = fixture.componentInstance;
    const price = component.items.at(0).controls.price;
    price.setValue('14.25');
    price.markAsDirty();
    component.saveItems();
    http
      .expectOne((r) => r.url === apiUrl('/price-lists/3/items') && r.method === 'POST')
      .flush({ success: true, statusCode: 200, data: { revision: 5 } });

    expect(component.priceList()?.revision).toBe(5);
    flushLoad([{ ...item(1), price: '14.25' }], 4, 5);
    expect(component.priceList()?.revision).toBe(5);
    expect(component.canEditItems()).toBe(true);
  });

  it('sends only edited rows and preserves them on a revision conflict', () => {
    setUp();
    fixture.detectChanges();
    flushLoad([item(1), item(2)]);

    const component = fixture.componentInstance;
    const price = component.items.at(0).controls.price;
    price.setValue('14.25');
    price.markAsDirty();
    component.saveItems();

    const write = http.expectOne((r) => r.url === apiUrl('/price-lists/3/items') && r.method === 'POST');
    expect(write.request.body).toEqual({
      expected_revision: 4,
      items: [{ variant_id: 101, price: '14.25', min_quantity: 1 }],
    });
    write.flush(
      { success: false, statusCode: 409, data: { current_revision: 5 }, message: 'Conflict' },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.conflict()).toBe(true);
    expect(component.hasUnsavedChanges()).toBe(true);
    expect(price.value).toBe('14.25');
    expect(component.canEditItems()).toBe(false);
  });
});

function item(id: number): PriceListItem {
  return { id, price_list_id: 3, variant_id: id + 100, price: '15.00', min_quantity: 1 };
}

function priceList(revision: number): Record<string, unknown> {
  return {
    id: 3,
    tenant_id: 1,
    user_group_id: null,
    audience_type: 1,
    name: 'Wholesale',
    currency_id: 1,
    currency_code: 'USD',
    is_active: true,
    effective_state: 'live',
    priority: 0,
    priority_selection_enabled: true,
    revision,
    valid_from: null,
    valid_to: null,
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
