import { FormControl, FormGroup } from '@angular/forms';

import {
  ADMIN_AVATAR_MAX_BYTES,
  ADMIN_IMPORT_EXTENSIONS,
  ADMIN_IMPORT_MAX_BYTES,
  adminEmailValidators,
  adminNameValidators,
  adminPasswordValidators,
  adminPhoneValidators,
  loginIdentityValidators,
  optionalAdminBirthDateValidators,
  optionalAdminUsernameValidators,
  recoveryCodeValidators,
  recoveryEmailValidators,
  validateAdminAvatar,
  validateAdminImportFile,
} from './admin-auth.validators';

describe('admin auth validator bundles', () => {
  it('accepts a blank birth date but rejects today or later', () => {
    const birthDate = control('', optionalAdminBirthDateValidators());
    expect(birthDate.valid).toBe(true);

    // The validator compares against local midnight, so the fixture dates must
    // be local calendar days — a UTC ISO string is "yesterday" between local
    // midnight and UTC midnight and flake-fails the assertions.
    const today = localDateString(new Date());
    birthDate.setValue(today);
    expect(birthDate.hasError('beforeToday')).toBe(true);

    const future = localDateString(new Date(Date.now() + 86_400_000));
    birthDate.setValue(future);
    expect(birthDate.hasError('beforeToday')).toBe(true);

    birthDate.setValue('1990-04-02');
    expect(birthDate.valid).toBe(true);
  });

  it('keeps login fields required only', () => {
    const identity = control('', loginIdentityValidators());
    identity.markAsTouched();

    expect(identity.hasError('required')).toBe(true);

    identity.setValue('not-an-email and still allowed');
    expect(identity.valid).toBe(true);
  });

  it('validates recovery identity and alphanumeric code without account existence checks', () => {
    const identity = control('bad', recoveryEmailValidators());
    const code = control('12 34', recoveryCodeValidators());

    expect(identity.hasError('pattern')).toBe(true);
    expect(code.hasError('pattern')).toBe(true);

    identity.setValue('admin@example.com');
    code.setValue('A12345');

    expect(identity.valid).toBe(true);
    expect(code.valid).toBe(true);

    identity.setValue('01001001001');
    expect(identity.valid).toBe(true);
  });

  it('matches backend admin profile name, email and phone rules', () => {
    const name = control('short', adminNameValidators());
    const email = control('bad', adminEmailValidators());
    const phone = control('0100-1001001', adminPhoneValidators());

    expect(name.hasError('minlength')).toBe(true);
    expect(email.hasError('email')).toBe(true);
    expect(phone.hasError('e164')).toBe(true);
  });

  it('allows an omitted optional admin username', () => {
    expect(control('', optionalAdminUsernameValidators()).valid).toBe(true);
  });

  it('allows a whitespace-only optional admin username', () => {
    expect(control('   ', optionalAdminUsernameValidators()).valid).toBe(true);
  });

  it('rejects a 5-character optional admin username', () => {
    const username = control('abcde', optionalAdminUsernameValidators());

    expect(username.hasError('minlength')).toBe(true);
  });

  it('allows a 6-character optional admin username', () => {
    expect(control('abcdef', optionalAdminUsernameValidators()).valid).toBe(true);
  });

  it('enforces the canonical admin password policy with confirmation', () => {
    const form = new FormGroup({
      password: control('weak', adminPasswordValidators('password_confirmation')),
      password_confirmation: control('different', []),
    });

    expect(form.controls.password.hasError('passwordPolicy')).toBe(true);

    form.controls.password.setValue('Str0ng!pass');
    form.controls.password_confirmation.setValue('Str0ng!pass');
    form.controls.password.updateValueAndValidity();

    expect(form.controls.password.valid).toBe(true);
  });

  it('validates admin avatar type and size before upload', () => {
    const badType = new File(['x'], 'avatar.gif', { type: 'image/gif' });

    expect(validateAdminAvatar(badType)).toBe('profile.avatar.invalidType');
    expect(validateAdminAvatar(sizedPng(ADMIN_AVATAR_MAX_BYTES))).toBeNull();
    expect(validateAdminAvatar(sizedPng(ADMIN_AVATAR_MAX_BYTES + 1))).toBe(
      'profile.avatar.tooLarge',
    );
  });

  it('caps the avatar at the backend max:5000 kilobyte ceiling, not 5 MiB', () => {
    expect(ADMIN_AVATAR_MAX_BYTES).toBe(5000 * 1024);

    // A file between 5000 KB and 5 MiB passes a naive MiB check but is rejected
    // by Laravel, so it must be rejected client-side too.
    expect(validateAdminAvatar(sizedPng(5 * 1024 * 1024))).toBe('profile.avatar.tooLarge');
  });

  it('validates admin import extensions and the backend max:10240 kilobyte ceiling', () => {
    expect(ADMIN_IMPORT_EXTENSIONS).toEqual(['xlsx', 'xls', 'csv']);
    expect(ADMIN_IMPORT_MAX_BYTES).toBe(10240 * 1024);
    expect(validateAdminImportFile(sizedFile('admins.xlsx', ADMIN_IMPORT_MAX_BYTES))).toBeNull();
    expect(validateAdminImportFile(sizedFile('admins.pdf', 1024))).toBe('invalidExtension');
    expect(validateAdminImportFile(sizedFile('admins.csv', ADMIN_IMPORT_MAX_BYTES + 1))).toBe(
      'tooLarge',
    );
  });
});

function sizedPng(bytes: number): File {
  const file = new File(['x'], 'avatar.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

function sizedFile(name: string, bytes: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

function control(
  value: string,
  validators: ReturnType<typeof loginIdentityValidators>,
): FormControl<string> {
  return new FormControl(value, { nonNullable: true, validators });
}

function localDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
