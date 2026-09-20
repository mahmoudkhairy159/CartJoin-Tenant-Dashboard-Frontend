import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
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
  function flushLoad(): void {
    http
      .expectOne((r) => r.url === apiUrl('/price-lists/3') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: priceList() });
    http
      .expectOne((r) => r.url === apiUrl('/price-lists/3/items') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: { data: [], pagination: {} } });
    fixture.detectChanges();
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
});

function priceList(): Record<string, unknown> {
  return {
    id: 3,
    tenant_id: 1,
    user_group_id: null,
    name: 'Wholesale',
    currency_id: 1,
    currency_code: 'USD',
    is_active: true,
    valid_from: null,
    valid_to: null,
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
