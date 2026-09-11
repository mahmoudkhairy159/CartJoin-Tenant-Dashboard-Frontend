import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ResetPasswordComponent } from './reset-password.component';

describe('ResetPasswordComponent', () => {
  const api = { resetPassword: vi.fn() };

  const build = async (): Promise<ResetPasswordComponent> => {
    api.resetPassword.mockReset();
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ResetPasswordComponent],
        providers: [
          provideNoopAnimations(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: AuthApiService, useValue: api },
        ],
      })
      .compileComponents();

    const recovery = TestBed.inject(PasswordRecoveryStore);
    recovery.request('admin@example.com');
    recovery.verify('123456');

    const component = TestBed.createComponent(ResetPasswordComponent).componentInstance;
    component.form.setValue({ password: 'Str0ng!pass', password_confirmation: 'Str0ng!pass' });
    return component;
  };

  const fail = (error: ApiError): void => {
    api.resetPassword.mockReturnValue(throwError(() => error));
  };

  it('offers a restart when the code is rejected instead of a generic error', async () => {
    const component = await build();
    fail({ statusCode: 400, message: 'Invalid code' });

    component.submit();

    expect(component.codeRejected()).toBe(true);
    expect(component.error()).toBe('auth.recovery.reset.codeRejected');
  });

  it('maps a 422 policy violation onto the password field', async () => {
    const component = await build();
    fail({ statusCode: 422, message: 'Invalid', errors: { password: ['Too weak'] } });

    component.submit();

    expect(component.form.controls.password.getError('api')).toBe('Too weak');
    expect(component.codeRejected()).toBe(false);
  });

  it('reports a throttle distinctly from a rejected code', async () => {
    const component = await build();
    fail({ statusCode: 429, message: 'Too Many Attempts.', retryAfter: 30 });

    component.submit();

    expect(component.error()).toBe('auth.recovery.throttled');
    expect(component.codeRejected()).toBe(false);
  });
});
