import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { RecommendationRail } from '@domain/enums/recommendation-rail';
import {
  RecommendationExclusion,
  RecommendationExclusionCreated,
  RecommendationExclusionList,
  RecommendationExclusionPayload,
  RecommendationPerformance,
  RecommendationPin,
  RecommendationPinCreated,
  RecommendationPinKey,
  RecommendationPinList,
  RecommendationPinPayload,
} from '@domain/models/recommendation.model';

export interface RecommendationWriteOptions {
  context?: HttpContext;
}

export interface RecommendationPerformanceQuery {
  rail?: RecommendationRail;
  /** Defaults to 30 server-side. */
  days?: number;
}

/**
 * Recommendation curation, from
 * `Modules/RecommendationEngine/routes/tenant-api.php`.
 *
 * ```
 * GET    recommendations/exclusions     listExclusions
 * POST   recommendations/exclusions     storeExclusion
 * DELETE recommendations/exclusions     destroyExclusion   (body, not a path id)
 * GET    recommendations/pins           listPins
 * POST   recommendations/pins           storePin
 * DELETE recommendations/pins           destroyPin         (body, not a path id)
 * GET    recommendations/performance    performance
 * ```
 *
 * Two things this service exists to encode:
 *
 * - **Both deletes carry a body.** The row is identified by a composite key
 *   (`product_id` + `scope`, or `product_id` + `related_product_id` +
 *   `placement`), so there is no id to put in the path. `ApiClient.delete`
 *   takes no body, which is why these two go through `request()` directly.
 */
@Injectable({ providedIn: 'root' })
export class RecommendationsApiService {
  private readonly api = inject(ApiClient);

  private readonly exclusionsPath = 'recommendations/exclusions';
  private readonly pinsPath = 'recommendations/pins';

  // ------------------------------------------------------------------
  // Exclusions
  // ------------------------------------------------------------------

  listExclusions(page = 1, perPage = 15): Observable<Paginated<RecommendationExclusion>> {
    return this.api.get<RecommendationExclusionList>(this.exclusionsPath, {
      params: toQueryParams({ page, per_page: perPage }),
    }).pipe(map((result) => {
      const items = [...(result?.exclusions ?? [])];
      return {
        items,
        pagination: result?.pagination ?? {
          current_page: 1, last_page: 1, per_page: perPage, total: items.length,
          from: items.length ? 1 : null, to: items.length || null,
        },
      };
    }));
  }

  createExclusion(
    payload: RecommendationExclusionPayload,
    options: RecommendationWriteOptions = {},
  ): Observable<RecommendationExclusionCreated | undefined> {
    return this.api.post<RecommendationExclusionCreated>(this.exclusionsPath, payload, options);
  }

  /** The composite key travels in the body, because there is no id in the path. */
  destroyExclusion(
    payload: RecommendationExclusionPayload,
    options: RecommendationWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.request<void>('DELETE', this.exclusionsPath, {
      ...options,
      body: payload,
    });
  }

  // ------------------------------------------------------------------
  // Pins
  // ------------------------------------------------------------------
  listPins(page = 1, perPage = 15): Observable<Paginated<RecommendationPin>> {
    return this.api.get<RecommendationPinList>(this.pinsPath, {
      params: toQueryParams({ page, per_page: perPage }),
    }).pipe(map((result) => {
      if (!result?.pagination || !Array.isArray(result.pins)) {
        throw new Error('The recommendation pins response was incomplete.');
      }
      return { items: result.pins, pagination: result.pagination };
    }));
  }


  createPin(
    payload: RecommendationPinPayload,
    options: RecommendationWriteOptions = {},
  ): Observable<RecommendationPinCreated | undefined> {
    return this.api.post<RecommendationPinCreated>(this.pinsPath, payload, options);
  }

  /** Same composite key as the create, minus `sort_order`. */
  destroyPin(
    payload: RecommendationPinKey,
    options: RecommendationWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.request<void>('DELETE', this.pinsPath, { ...options, body: payload });
  }

  // ------------------------------------------------------------------
  // Performance
  // ------------------------------------------------------------------

  /**
   * Daily impressions and clicks per rail over a trailing window.
   *
   * `days` defaults to 30 server-side, and `rail` narrows to one rail. The
   * response echoes `rail` as PHP serialised the enum object, which is not a
   * shape worth depending on — the caller already knows what it asked for.
   */
  performance(
    query: RecommendationPerformanceQuery = {},
  ): Observable<RecommendationPerformance | undefined> {
    return this.api.get<RecommendationPerformance>('recommendations/performance', {
      params: toQueryParams({ rail: query.rail, days: query.days }),
    });
  }
}
