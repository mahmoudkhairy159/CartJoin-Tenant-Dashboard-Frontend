import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  ChangePasswordRequest,
  DeviceRegistrationRequest,
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  ProfileUpdateRequest,
  ResetPasswordRequest,
  TokenResponse,
  VerifyOtpCodeRequest,
} from '@core/auth/auth.models';
import { TenantAdmin } from '@domain/models/tenant-admin.model';

/**
 * The `tenant-api` session endpoints.
 *
 * Paths verified against `Modules/Auth/routes/tenant-api.php`. Three differ
 * from the platform-admin surface and are easy to get wrong when porting:
 *
 * - change-password is **`/change-password`**, not `/me/change-password`
 * - the FCM token registers at **`/auth/update-fcm-token`**, not `/me/…`
 * - account closure is **`DELETE /auth/account`**, not `DELETE /me/account`
 *
 * There is also no `get-fcm-token` on this guard — the tenant `AuthController`
 * exposes `setFcmToken` only — so registered devices cannot be listed back.
 */
@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly api = inject(ApiClient);

  login(payload: LoginRequest): Observable<LoginResponse | undefined> {
    return this.api.post<LoginResponse>('/auth/login', payload);
  }

  logout(): Observable<void | undefined> {
    return this.api.post<void>('/auth/logout');
  }

  refreshToken(): Observable<TokenResponse | undefined> {
    return this.api.post<TokenResponse>('/auth/refresh-token');
  }

  getInfo(): Observable<TenantAdmin | undefined> {
    return this.api.get<TenantAdmin>('/auth/get-info');
  }

  updateInfo(payload: ProfileUpdateRequest | FormData): Observable<TenantAdmin | undefined> {
    return this.api.post<TenantAdmin>('/auth/update-info', payload);
  }

  changePassword(payload: ChangePasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/change-password', payload);
  }

  updateFcmToken(payload: DeviceRegistrationRequest): Observable<void | undefined> {
    return this.api.post<void>('/auth/update-fcm-token', payload);
  }

  closeAccount(): Observable<void | undefined> {
    return this.api.delete<void>('/auth/account');
  }

  forgotPassword(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/forgot-password', payload);
  }

  resendOtpCode(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/resend-otp-code', payload);
  }

  verifyOtpCode(payload: VerifyOtpCodeRequest): Observable<void | undefined> {
    return this.api.post<void>('/verify-otp-code', payload);
  }

  resetPassword(payload: ResetPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/reset-password', payload);
  }
}
