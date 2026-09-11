import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { ChangePasswordComponent } from './change-password.component';

describe('ChangePasswordComponent', () => {
  it('maps 401 to the old_password field', async () => {
    await TestBed.configureTestingModule({
      imports: [ChangePasswordComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: ProfileApiService,
          useValue: {
            changePassword: vi.fn(() => throwError(() => ({ statusCode: 401, message: 'Wrong' }))),
          },
        },
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();

    const component = TestBed.createComponent(ChangePasswordComponent).componentInstance;
    component.form.setValue({
      old_password: 'old',
      password: 'Strong1!',
      password_confirmation: 'Strong1!',
    });

    component.submit();

    expect(component.oldPasswordError()).toBe('profile.changePassword.currentIncorrect');
  });
});
