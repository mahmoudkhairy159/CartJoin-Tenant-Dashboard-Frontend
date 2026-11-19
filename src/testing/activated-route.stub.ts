import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Provider } from '@angular/core';
import { of } from 'rxjs';

/**
 * An `ActivatedRoute` stub for a detail page.
 *
 * Every detail screen renders `app-detail-tabs`, whose constructor subscribes
 * to `route.queryParamMap` to read the `tab` param. A stub carrying only
 * `paramMap` therefore fails the component at construction with
 * "Cannot read properties of undefined (reading 'pipe')" — a failure in the
 * shared component, not in the screen under test. Route stubs for a detail
 * page go through here so that trap is sprung once, not per spec.
 *
 * @param params route params, e.g. the record's `id`
 * @param queryParams query params, e.g. `{ tab: 'shipments' }` to open a
 *   specific tab
 */
export function provideActivatedRouteStub(
  params: Record<string, string> = {},
  queryParams: Record<string, string> = {},
): Provider {
  return {
    provide: ActivatedRoute,
    useValue: {
      paramMap: of(convertToParamMap(params)),
      queryParamMap: of(convertToParamMap(queryParams)),
      snapshot: {
        paramMap: convertToParamMap(params),
        queryParamMap: convertToParamMap(queryParams),
      },
    },
  };
}
