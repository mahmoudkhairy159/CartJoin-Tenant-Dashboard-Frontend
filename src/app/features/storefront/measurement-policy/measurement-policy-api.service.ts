import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
export interface MeasurementPolicy {
  scope_key: string;
  enabled: boolean;
  notice_version: number;
  notice: { en: string; ar: string };
  journey_seconds: 86400;
}
function policy(v: unknown): MeasurementPolicy {
  const p = v as MeasurementPolicy;
  if (
    !p ||
    typeof p.enabled !== 'boolean' ||
    !Number.isSafeInteger(p.notice_version) ||
    p.notice_version < 1 ||
    p.journey_seconds !== 86400 ||
    !/^[0-9a-f]{64}$/.test(p.scope_key) ||
    typeof p.notice?.en !== 'string' ||
    typeof p.notice?.ar !== 'string'
  )
    throw Error('Unsupported policy');
  return {
    scope_key: p.scope_key,
    enabled: p.enabled,
    notice_version: p.notice_version,
    notice: { en: p.notice.en, ar: p.notice.ar },
    journey_seconds: 86400,
  };
}
@Injectable({ providedIn: 'root' })
export class MeasurementPolicyApiService {
  private readonly api = inject(ApiClient);
  read() {
    return this.api.get<unknown>('storefront/measurement/policy').pipe(map(policy));
  }
  save(enabled: boolean, expected_version: number) {
    return this.api
      .put<unknown>('storefront/measurement/policy', { enabled, expected_version })
      .pipe(map(policy));
  }
}
