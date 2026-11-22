import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { AuthService } from '@core/auth/auth.service';
import { OwnershipTransferApi } from '@features/my-store/services/ownership-transfer-api.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let profileApi: {
    updateProfile: ReturnType<typeof vi.fn>;
    closeAccount: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    profileApi = {
      updateProfile: vi.fn(() => of(undefined)),
      closeAccount: vi.fn(() => of(undefined)),
    };
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ProfileApiService, useValue: profileApi },
        { provide: OwnershipTransferApi, useValue: { pending: () => of(null) } },
        { provide: AuthService, useValue: { getInfo: () => of(undefined) } },
        provideTranslateStub(),
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setTenantAdmin(null);
    component = TestBed.createComponent(ProfileComponent).componentInstance;
  });

  it('reports required, phone and uniqueness field errors', () => {
    component.form.controls.name.markAsTouched();
    expect(component.fieldError('name')).toBe('validation.required');

    component.form.controls.phone.setValue('0100-1001001');
    component.form.controls.phone.markAsTouched();
    expect(component.fieldError('phone')).toBe('validation.e164');

    component.form.controls.email.setErrors({ api: 'Email has already been taken.' });
    component.form.controls.email.markAsTouched();
    expect(component.fieldError('email')).toBe('Email has already been taken.');
  });

  // The file itself is now validated inside AvatarFieldComponent (see its own
  // spec); what this page still owns is refusing to submit while that rejection
  // stands, so no request is issued for a file the backend would 422.
  it('issues no request while the avatar is rejected', () => {
    component.avatarError.set('profile.avatar.tooLarge');
    component.submit();

    expect(profileApi.updateProfile).not.toHaveBeenCalled();
  });

  it('sends the avatar once a valid file is chosen', () => {
    const file = new File(['x'], 'avatar.png', { type: 'image/png' });
    component.form.setValue({
      name: 'Platform Admin',
      username: 'platformadmin',
      email: 'admin@example.com',
      phone: '+201001001001',
      birth_date: '',
    });

    component.onAvatarChange(file);
    component.submit();

    expect(profileApi.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ image: file }));
  });
});
