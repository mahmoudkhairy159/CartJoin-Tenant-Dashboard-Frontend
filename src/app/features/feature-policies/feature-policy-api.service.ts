import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient, ApiResult } from '@core/api/api-client.service';
import { SETTINGS_REVISION } from '@core/api/settings-revision';
import { formWriteOptions } from '@shared/forms/form-write-options';

import { FeaturePolicy, FeaturePolicyDefaults, FeaturePolicySubject } from './feature-policy.model';

@Injectable({ providedIn: 'root' })
export class FeaturePolicyApiService {
  private readonly api = inject(ApiClient);
  private readonly path = 'feature-policies';

  list(): Observable<ApiResult<FeaturePolicy[]>> {
    return this.api.requestWithResponse<FeaturePolicy[]>('GET', this.path);
  }

  update(key: string, defaults: FeaturePolicyDefaults, revision: string, reason: string): Observable<ApiResult<FeaturePolicy>> {
    return this.api.requestWithResponse<FeaturePolicy>('PUT', this.featurePath(key), {
      ...formWriteOptions(), headers: { [SETTINGS_REVISION]: revision }, body: { ...defaults, reason },
    });
  }

  subjects(key: string, search: string): Observable<ApiResult<FeaturePolicySubject[]>> {
    return this.api.requestWithResponse<FeaturePolicySubject[]>('GET', `${this.featurePath(key)}/subjects`, {
      params: search ? { search } : {},
    });
  }

  updateSubject(
    key: string,
    id: number,
    enabled: boolean | null,
    revision: string,
    reason: string,
  ): Observable<ApiResult<FeaturePolicySubject>> {
    const path = `${this.featurePath(key)}/subjects/${id}`;
    return this.api.requestWithResponse<FeaturePolicySubject>(enabled === null ? 'DELETE' : 'PUT', path, {
      ...formWriteOptions(),
      headers: { [SETTINGS_REVISION]: revision },
      body: enabled === null ? { reason } : { enabled, reason },
    });
  }

  private featurePath(key: string): string {
    return `${this.path}/${encodeURIComponent(key)}`;
  }
}
