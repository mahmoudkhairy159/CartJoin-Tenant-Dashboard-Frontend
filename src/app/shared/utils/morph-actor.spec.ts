import {
  ASSIGNABLE_MORPH_ACTOR_KINDS,
  MORPH_ACTOR_CLASSES,
  isMorphActorClass,
  morphActorClassQueryValue,
  morphActorKind,
} from './morph-actor';

/**
 * The single source of truth for morph class names. It is load-bearing twice
 * over: the `creatorType`/`assignedType` filters compare against the raw stored
 * FQCN, and `assigned_type` is written with **no** server-side validation.
 */
describe('morph-actor', () => {
  it('spells the four namespaces exactly as the backend stores them', () => {
    // Verified against each model's `namespace` declaration; there is no
    // `enforceMorphMap` anywhere in the backend, so these are literal.
    expect(MORPH_ACTOR_CLASSES).toEqual({
      admin: 'Modules\\Admin\\App\\Models\\Admin',
      'tenant-admin': 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
      'vendor-admin': 'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
      user: 'Modules\\User\\App\\Models\\User',
    });
  });

  it('excludes User from the assignable set', () => {
    expect(ASSIGNABLE_MORPH_ACTOR_KINDS).toEqual(['admin', 'tenant-admin', 'vendor-admin']);
  });

  describe('morphActorKind', () => {
    it('normalizes an FQCN, a class_basename and an alias to one key', () => {
      expect(morphActorKind('Modules\\TenantAdmin\\App\\Models\\TenantAdmin')).toBe('tenant-admin');
      expect(morphActorKind('TenantAdmin')).toBe('tenant-admin');
      expect(morphActorKind('tenant_admin')).toBe('tenant-admin');
      expect(morphActorKind('tenant-admin')).toBe('tenant-admin');
    });

    it('returns null for anything unrecognised rather than echoing it', () => {
      expect(morphActorKind('App\\Evil\\Whatever')).toBeNull();
      expect(morphActorKind('')).toBeNull();
      expect(morphActorKind(null)).toBeNull();
      expect(morphActorKind(undefined)).toBeNull();
    });
  });

  describe('isMorphActorClass', () => {
    it('is an allow-list test, not a shape test', () => {
      expect(isMorphActorClass(MORPH_ACTOR_CLASSES.admin)).toBe(true);
      // Looks exactly like a class name and is still rejected.
      expect(isMorphActorClass('Modules\\Attacker\\App\\Models\\Admin')).toBe(false);
      expect(isMorphActorClass('Admin')).toBe(false);
      expect(isMorphActorClass(42)).toBe(false);
    });
  });

  describe('morphActorClassQueryValue', () => {
    it('accepts an FQCN or a short kind and always yields an FQCN', () => {
      expect(morphActorClassQueryValue(MORPH_ACTOR_CLASSES.user)).toBe(
        'Modules\\User\\App\\Models\\User',
      );
      expect(morphActorClassQueryValue('vendor-admin')).toBe(
        'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
      );
    });

    it('drops an unknown value so it never reaches the query string', () => {
      expect(morphActorClassQueryValue('App\\Evil\\Whatever')).toBeUndefined();
      expect(morphActorClassQueryValue(undefined)).toBeUndefined();
    });
  });
});
