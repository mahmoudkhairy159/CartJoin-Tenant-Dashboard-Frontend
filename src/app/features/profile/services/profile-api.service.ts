import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import {
  ChangePasswordRequest,
  DeviceRegistrationRequest,
  ProfileUpdateRequest,
} from '@core/auth/auth.models';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { TenantAdmin } from '@domain/models/tenant-admin.model';

@Injectable({ providedIn: 'root' })
export class ProfileApiService {
  private readonly authApi = inject(AuthApiService);
  private readonly auth = inject(AuthService);

  current(): Observable<TenantAdmin | undefined> {
    return this.authApi.getInfo();
  }

  updateProfile(payload: ProfileUpdateRequest): Observable<TenantAdmin | undefined> {
    return this.authApi.updateInfo(this.toPayload(payload));
  }

  changePassword(payload: ChangePasswordRequest): Observable<void | undefined> {
    return this.authApi.changePassword(payload);
  }

  /**
   * Registers this browser/device for push.
   *
   * Write-only by necessity: the tenant guard has no `get-fcm-token`, so
   * previously registered devices cannot be read back and there is no device
   * list to render.
   */
  registerDevice(payload: DeviceRegistrationRequest): Observable<void | undefined> {
    return this.authApi.updateFcmToken(payload);
  }

  closeAccount(): Observable<void | undefined> {
    return this.authApi.closeAccount().pipe(tap(() => this.auth.closeSessionAndRedirect()));
  }

  private toPayload(payload: ProfileUpdateRequest): ProfileUpdateRequest | FormData {
    if (!payload.image) {
      const { image: _image, ...jsonPayload } = payload;
      return jsonPayload;
    }

    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });
    return formData;
  }
}
