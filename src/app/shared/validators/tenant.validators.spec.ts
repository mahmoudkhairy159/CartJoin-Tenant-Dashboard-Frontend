import { FormControl } from '@angular/forms';

import {
  TENANT_IMPORT_EXTENSIONS,
  TENANT_TEXT_MAX_LENGTH,
  optionalTenantEmailValidators,
  validateTenantImportFile,
  validateTenantLogo,
} from './tenant.validators';

function file(name: string, type: string, size: number): File {
  return new File([new ArrayBuffer(size)], name, { type });
}

describe('tenant.validators', () => {
  describe('validateTenantLogo', () => {
    it('accepts a logo exactly at the tenant limit of 15,360,000 bytes', () => {
      expect(validateTenantLogo(file('logo.png', 'image/png', 15_360_000))).toBeNull();
    });

    it('rejects a logo one byte over the tenant limit', () => {
      expect(validateTenantLogo(file('logo.png', 'image/png', 15_360_001))).toBe(
        'tenants.logo.tooLarge',
      );
    });

    it('enforces the tenant limit, not the admin avatar limit of 5,120,000 bytes', () => {
      // A 10 MB logo is over the admin avatar ceiling but well under the
      // tenant one — it must be accepted here.
      expect(validateTenantLogo(file('logo.png', 'image/png', 10_485_760))).toBeNull();
    });

    it('rejects a wrong mime type before considering size', () => {
      expect(validateTenantLogo(file('logo.gif', 'image/gif', 1024))).toBe(
        'tenants.logo.invalidType',
      );
    });
  });

  describe('validateTenantImportFile', () => {
    it.each([...TENANT_IMPORT_EXTENSIONS])('accepts a .%s spreadsheet', (extension) => {
      expect(validateTenantImportFile(file(`tenants.${extension}`, '', 1024))).toBeNull();
    });

    it('rejects an unsupported extension', () => {
      expect(validateTenantImportFile(file('tenants.txt', 'text/plain', 1024))).toBe(
        'invalidExtension',
      );
    });

    it('rejects a file over 10,485,760 bytes', () => {
      expect(validateTenantImportFile(file('tenants.csv', 'text/csv', 10_485_761))).toBe(
        'tooLarge',
      );
    });
  });

  describe('optionalTenantEmailValidators', () => {
    const validators = optionalTenantEmailValidators();

    function errors(value: string): unknown {
      const control = new FormControl(value, { validators });
      control.updateValueAndValidity();
      return control.errors;
    }

    it('accepts a blank email', () => {
      expect(errors('')).toBeNull();
      expect(errors('   ')).toBeNull();
    });

    it('rejects a value longer than 255 characters', () => {
      expect(errors(`${'a'.repeat(TENANT_TEXT_MAX_LENGTH)}@x.com`)).toEqual(
        expect.objectContaining({ maxlength: expect.anything() }),
      );
    });
  });
});
