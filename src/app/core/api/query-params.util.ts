import { HttpParams } from '@angular/common/http';

export type QueryParamPrimitive = string | number | boolean;
export type QueryParamValue =
  QueryParamPrimitive | readonly QueryParamPrimitive[] | null | undefined;

export function toQueryParams(filters: Record<string, QueryParamValue>): HttpParams {
  let params = new HttpParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      return;
    }

    if (Array.isArray(value)) {
      value.forEach((item) => {
        params = params.append(key, String(item));
      });
      return;
    }

    params = params.set(key, String(value));
  });

  return params;
}
