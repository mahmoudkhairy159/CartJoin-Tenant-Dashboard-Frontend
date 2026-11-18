import { TenantAdmin } from '@domain/models/tenant-admin.model';

export interface SessionCredential {
  /** Browser session lineage; changes on sign-in, survives token rotation. */
  sessionId?: string;
  token: string;
  /** When the access token stops being accepted. */
  expiresAt: number;
  /**
   * When the session can no longer be renewed at all.
   *
   * Access tokens are short lived (an hour), so `expiresAt` passing is routine
   * and simply means "renew". Only `refreshableUntil` passing means the
   * administrator has to sign in again.
   */
  refreshableUntil: number;
}

export interface TokenResponse {
  token: string;
  expires_in_minutes: number;
  refresh_expires_in_minutes: number;
}

export interface LoginRequest {
  identity: string;
  password: string;
}

export interface LoginResponse extends TokenResponse {
  /**
   * The tenant surface keys the actor `tenant_admin`, not `admin`.
   * Verified in Modules/Auth/App/Http/Controllers/Tenant/AuthController.php.
   */
  tenant_admin: TenantAdmin;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface VerifyOtpCodeRequest {
  email: string;
  code: string;
}

export interface ResetPasswordRequest extends VerifyOtpCodeRequest {
  password: string;
  password_confirmation: string;
}

export interface ChangePasswordRequest {
  old_password: string;
  password: string;
  password_confirmation: string;
}

export interface DeviceRegistrationRequest {
  token: string;
  device_id?: string;
}

export interface ProfileUpdateRequest {
  name: string;
  username: string;
  email: string;
  phone: string;
  birth_date?: string | null;
  image?: File;
}
