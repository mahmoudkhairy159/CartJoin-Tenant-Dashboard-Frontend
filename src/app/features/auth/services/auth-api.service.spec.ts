import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { AuthApiService } from './auth-api.service';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { apiUrl } from '../../../../testing/api-url';

describe('AuthApiService', () => {
  let service: AuthApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Auth/routes/tenant-api.php', () => {
    service.login({ identity: 'owner', password: 'secret' }).subscribe();
    expectRequest(apiUrl('/auth/login'), 'POST').flush(
      envelope({ tenant_admin: tenantAdmin(), token: 't', expires_in_minutes: 60 }),
    );

    service.logout().subscribe();
    expectRequest(apiUrl('/auth/logout'), 'POST').flush(message());

    service.refreshToken().subscribe();
    expectRequest(apiUrl('/auth/refresh-token'), 'POST').flush(
      envelope({ token: 't2', expires_in_minutes: 60 }),
    );

    service.getInfo().subscribe();
    expectRequest(apiUrl('/auth/get-info'), 'GET').flush(envelope(tenantAdmin()));

    service
      .updateInfo({
        name: 'Store Owner',
        username: 'owner01',
        email: 'owner@example.com',
        phone: '+201001001001',
      })
      .subscribe();
    expectRequest(apiUrl('/auth/update-info'), 'POST').flush(envelope(tenantAdmin()));

    // Unprefixed on this guard — `/me/change-password` is the admin surface.
    service
      .changePassword({
        old_password: 'old',
        password: 'Strong1!',
        password_confirmation: 'Strong1!',
      })
      .subscribe();
    expectRequest(apiUrl('/change-password'), 'POST').flush(message());

    service.updateFcmToken({ token: 'device' }).subscribe();
    expectRequest(apiUrl('/auth/update-fcm-token'), 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service.closeAccount().subscribe();
    expectRequest(apiUrl('/auth/account'), 'DELETE').flush(message());

    service.forgotPassword({ email: 'owner@example.com' }).subscribe();
    expectRequest(apiUrl('/forgot-password'), 'POST').flush(message());

    service.resendOtpCode({ email: 'owner@example.com' }).subscribe();
    expectRequest(apiUrl('/resend-otp-code'), 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service.verifyOtpCode({ email: 'owner@example.com', code: '123456' }).subscribe();
    expectRequest(apiUrl('/verify-otp-code'), 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service
      .resetPassword({
        email: 'owner@example.com',
        code: '123456',
        password: 'Strong1!',
        password_confirmation: 'Strong1!',
      })
      .subscribe();
    expectRequest(apiUrl('/reset-password'), 'POST').flush(message());
  });

  it('sends no tenant scope on any auth call', () => {
    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    const request = http.expectOne(apiUrl('/auth/login'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.body).toEqual({ identity: 'owner', password: 'secret' });
    request.flush(envelope({ tenant_admin: tenantAdmin(), token: 't', expires_in_minutes: 60 }));
  });

  function expectRequest(url: string, method: string) {
    const request = http.expectOne(url);
    expect(request.request.method).toBe(method);
    return request;
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function message(statusCode = 200) {
  return { success: true, statusCode, message: 'ok' };
}

function tenantAdmin(): TenantAdmin {
  return {
    id: 1,
    tenant_id: 1,
    role_id: 1,
    email: 'owner@example.com',
    username: 'owner01',
    phone: '+201001001001',
    birth_date: null,
    name: 'Store Owner',
    is_active: 1,
    blocked: 0,
    is_owner: 1,
    deleted_by_user_at: null,
    email_verified_at: null,
    phone_verified_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-15',
    updated_at: '2026-08-15',
    role: {
      id: 1,
      name: 'Owner',
      description: null,
      permission_type: TenantRolePermissionType.ALL,
      permissions: null,
    },
  };
}
