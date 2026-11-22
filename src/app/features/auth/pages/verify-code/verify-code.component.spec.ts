import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VerifyCodeComponent } from './verify-code.component';

describe('VerifyCodeComponent', () => {
  const api = { verifyOtpCode: vi.fn(), resendOtpCode: vi.fn() };

  const build = async (): Promise<VerifyCodeComponent> => {
    api.verifyOtpCode.mockReset();
    api.resendOtpCode.mockReset();
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VerifyCodeComponent],
        providers: [
          provideNoopAnimations(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: AuthApiService, useValue: api },
        ],
      })
      .compileComponents();

    TestBed.inject(PasswordRecoveryStore).request('admin@example.com');
    return TestBed.createComponent(VerifyCodeComponent).componentInstance;
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  // A successful resend used to leave the button live, so the reader could
  // fire a second request the server was about to throttle with no hint that
  // waiting was expected.
  it('starts a 60 second cooldown after a successful resend', async () => {
    vi.useFakeTimers();
    const component = await build();
    api.resendOtpCode.mockReturnValue(of(undefined));

    component.resend();

    expect(api.resendOtpCode).toHaveBeenCalledWith({ email: 'admin@example.com' }, '');
    expect(component.message()).toBe('auth.recovery.verify.resent');
    expect(component.alertTone()).toBe('success');
    expect(component.busy()).toBe(false);
    expect(component.cooldownRemaining()).toBe(60);

    vi.advanceTimersByTime(1000);
    expect(component.cooldownRemaining()).toBe(59);
  });

  it('ignores a resend while the cooldown is running', async () => {
    const component = await build();
    api.resendOtpCode.mockReturnValue(of(undefined));

    component.resend();
    component.resend();

    expect(api.resendOtpCode).toHaveBeenCalledTimes(1);
  });

  it('uses Retry-After when the resend itself is throttled', async () => {
    const component = await build();
    api.resendOtpCode.mockReturnValue(
      throwError(() => ({ statusCode: 429, message: 'Too many', retryAfter: 17 }) as ApiError),
    );

    component.resend();

    expect(component.message()).toBe('auth.recovery.throttled');
    expect(component.alertTone()).toBe('danger');
    expect(component.cooldownRemaining()).toBe(17);
  });

  it('keeps a rejected code indistinguishable from an unknown email', async () => {
    const component = await build();
    component.form.setValue({ code: '123456' });
    api.verifyOtpCode.mockReturnValue(
      throwError(() => ({ statusCode: 400, message: 'Unknown email' }) as ApiError),
    );

    component.submit();

    expect(component.message()).toBe('auth.recovery.verify.invalid');
  });
});
