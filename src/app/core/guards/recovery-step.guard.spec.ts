import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree } from '@angular/router';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { recoveryStepGuard } from './recovery-step.guard';

describe('recoveryStepGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('redirects when step state is missing', () => {
    const verifyResult = TestBed.runInInjectionContext(() =>
      recoveryStepGuard('verify')({}, [], {} as never),
    );

    expect(verifyResult instanceof UrlTree).toBe(true);
  });

  it('allows reset only after a verified code', () => {
    const store = TestBed.inject(PasswordRecoveryStore);
    store.request('admin@example.com');
    store.verify('123456');

    expect(
      TestBed.runInInjectionContext(() => recoveryStepGuard('reset')({}, [], {} as never)),
    ).toBe(true);
  });
});
