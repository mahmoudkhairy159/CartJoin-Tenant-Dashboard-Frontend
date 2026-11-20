import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Paginated } from '@core/models/paginated.model';

import { RecommendationExclusionScope } from '@domain/enums/recommendation-exclusion-scope';
import { RecommendationPlacement } from '@domain/enums/recommendation-placement';
import { RecommendationRail } from '@domain/enums/recommendation-rail';
import {
  RecommendationExclusion,
  clickThroughRate,
  totalMetrics,
} from '@domain/models/recommendation.model';
import { RecommendationsApiService } from './recommendations-api.service';
import { apiUrl } from '../../../../testing/api-url';

describe('RecommendationsApiService', () => {
  let service: RecommendationsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RecommendationsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('passes the requested page and maps the exclusions to the shared page contract', () => {
    let exclusions: Paginated<RecommendationExclusion> | undefined;
    service.listExclusions(2, 25).subscribe((result) => (exclusions = result));

    expectOne('/recommendations/exclusions?page=2&per_page=25', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {
        exclusions: [
          { id: 1, product_id: 5, scope: RecommendationExclusionScope.ALL, scope_label: 'All' },
        ],
        pagination: { current_page: 2, last_page: 2, per_page: 25, total: 26, from: 26, to: 26 },
      },
    });

    expect(exclusions?.items[0]?.product_id).toBe(5);
    expect(exclusions?.pagination.total).toBe(26);
    expect(exclusions?.pagination.current_page).toBe(2);
  });

  it('treats a missing exclusions key as an empty list', () => {
    let exclusions: Paginated<RecommendationExclusion> | undefined;
    service.listExclusions().subscribe((result) => (exclusions = result));

    expectOne('/recommendations/exclusions?page=1&per_page=15', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {},
    });

    expect(exclusions?.items).toEqual([]);
  });

  /**
   * The reason this spec exists. The row has no id in the path — the composite
   * key is the body, and `ApiClient.delete` cannot carry one.
   */
  it('deletes an exclusion by sending its composite key as the body', () => {
    service
      .destroyExclusion({ product_id: 5, scope: RecommendationExclusionScope.SIMILAR })
      .subscribe();

    const request = expectOne('/recommendations/exclusions', 'DELETE');
    expect(request.request.body).toEqual({
      product_id: 5,
      scope: RecommendationExclusionScope.SIMILAR,
    });
  });

  it('deletes a pin by sending its composite key as the body', () => {
    service
      .destroyPin({
        product_id: 5,
        related_product_id: 9,
        placement: RecommendationPlacement.CART_PAGE,
      })
      .subscribe();

    const request = expectOne('/recommendations/pins', 'DELETE');
    expect(request.request.body).toEqual({
      product_id: 5,
      related_product_id: 9,
      placement: RecommendationPlacement.CART_PAGE,
    });
  });

  it('creates a pin without a tenant', () => {
    service.createPin({ product_id: 5, related_product_id: 9, sort_order: 1 }).subscribe();

    const body = expectOne('/recommendations/pins', 'POST').request.body as Record<string, unknown>;
    expect(body['related_product_id']).toBe(9);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('narrows the performance report by rail and window', () => {
    service.performance({ rail: RecommendationRail.TRENDING, days: 7 }).subscribe();

    const request = expectOne('/recommendations/performance', 'GET');
    expect(request.request.params.get('rail')).toBe(String(RecommendationRail.TRENDING));
    expect(request.request.params.get('days')).toBe('7');
    expect(request.request.params.has('tenantId')).toBe(false);
    request.flush({ success: true, statusCode: 200, data: { days: 7, rows: [] } });
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => (path.includes('?') ? r.urlWithParams : r.url) === apiUrl(path) && r.method === method);
  }
});

describe('recommendation metrics', () => {
  it('reports click-through to one decimal place', () => {
    expect(clickThroughRate({ rail: null, day: '2026-01-01', impressions: 200, clicks: 5 })).toBe(
      '2.5',
    );
  });

  /** Zero impressions is "no data", not a 0% rate. */
  it('reports no rate at all when nothing was shown', () => {
    expect(
      clickThroughRate({ rail: null, day: '2026-01-01', impressions: 0, clicks: 0 }),
    ).toBeNull();
  });

  it('totals the rows it was given', () => {
    expect(
      totalMetrics([
        { rail: null, day: '2026-01-01', impressions: 10, clicks: 1 },
        { rail: null, day: '2026-01-02', impressions: 5, clicks: 2 },
      ]),
    ).toEqual({ impressions: 15, clicks: 3 });
  });

  it('totals an empty report to zero', () => {
    expect(totalMetrics([])).toEqual({ impressions: 0, clicks: 0 });
  });
});
