import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { formWriteOptions } from '@shared/forms/form-write-options';

import { FeaturePolicy, FeaturePolicyDefaults, FeaturePolicySubject } from './feature-policy.model';

@Injectable({ providedIn: 'root' })
export class FeaturePolicyApiService {
  private readonly api = inject(ApiClient);
  private readonly path = 'feature-policies';

  list(): Observable<FeaturePolicy[] | undefined> {
    return this.api.get<FeaturePolicy[]>(this.path);
  }

  update(key: string, defaults: FeaturePolicyDefaults): Observable<FeaturePolicy | undefined> {
    return this.api.put<FeaturePolicy>(this.featurePath(key), defaults, formWriteOptions());
  }

  subjects(key: string, search: string): Observable<FeaturePolicySubject[] | undefined> {
    return this.api.get<FeaturePolicySubject[]>(`${this.featurePath(key)}/subjects`, {
      params: search ? { search } : {},
    });
  }

  updateSubject(
    key: string,
    id: number,
    enabled: boolean | null,
  ): Observable<FeaturePolicySubject | undefined> {
    const path = `${this.featurePath(key)}/subjects/${id}`;
    return enabled === null
      ? this.api.delete<FeaturePolicySubject>(path, formWriteOptions())
      : this.api.put<FeaturePolicySubject>(path, { enabled }, formWriteOptions());
  }

  private featurePath(key: string): string {
    return `${this.path}/${encodeURIComponent(key)}`;
  }
}
