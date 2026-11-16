import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLinkComponent } from './entity-link.component';
import { EntityType, entityCommands, auditEntityType } from '@shared/utils/entity-destinations';

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link [type]="type" [id]="id"><bdi>Acme</bdi></app-entity-link>`,
})
class Host {
  type: EntityType = 'tenant-admin';
  id: number | null = 42;
}

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link type="tenant-admin" [id]="42" [name]="name()" />`,
})
class SignalHost {
  readonly name = signal<string | null>(null);
}

describe('EntityLinkComponent', () => {
  let allowed: boolean;
  beforeEach(() => {
    allowed = true;
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        { provide: SessionStore, useValue: { tenantAdmin: () => ({ role: {} }) } },
        { provide: PermissionService, useValue: { has: () => allowed } },
      ],
    });
  });
  it.each([null, '', '#42'])(
    'keeps the unresolved reference %s quiet until its name arrives',
    async (name) => {
      const fixture = TestBed.createComponent(SignalHost);
      fixture.componentInstance.name.set(name);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('app-entity-link');
      expect(link.classList.contains('app-entity-link--unnamed')).toBe(true);
      expect(link.textContent.trim()).toBe('#42');
      fixture.componentInstance.name.set('Northwind');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(link.classList.contains('app-entity-link--unnamed')).toBe(false);
      expect(link.textContent.trim()).toBe('Northwind');
      expect(link.querySelector('a')?.getAttribute('title')).toBe('Northwind');
    },
  );

  it('renders a real anchor with the model id and preserves bidi content', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/tenant-admins/42');
    expect(fixture.nativeElement.querySelector('a bdi').textContent).toBe('Acme');
  });
  it('keeps text readable without a link when permission is missing', () => {
    allowed = false;
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Acme');
  });
  it('never creates broken links for absent or invalid identifiers', () => {
    for (const id of [null, undefined, 0, -1, NaN, 1.5, Infinity, '', '   '])
      expect(entityCommands('tenant-admin', id)).toBeNull();
    expect(entityCommands('tenant-role', 3)).toEqual(['/tenant-roles', 3]);
    expect(auditEntityType('tenant_admin')).toBe('tenant-admin');
    expect(auditEntityType('unknown_model')).toBeNull();
    // A platform admin or a customer may well be the actor on an audit row,
    // but this guard exposes no detail route for either — the label must still
    // render, just without a link.
    expect(auditEntityType('admin')).toBeNull();
    expect(auditEntityType('user')).toBeNull();
  });
  it('addresses a record by an opaque route key, not only a numeric id', () => {
    // Loyalty tiers and wallet cases are `whereUuid`-constrained, and a
    // settlement setting is addressed by its vendor id — linking on `row.id`
    // would 404 on all three.
    expect(entityCommands('loyalty-tier', '9f1c-uuid')).toEqual(['/loyalty/tiers', '9f1c-uuid']);
    expect(entityCommands('wallet-case', ' 7ab2-uuid ')).toEqual([
      '/wallet/reconciliation-cases',
      '7ab2-uuid',
    ]);
    expect(entityCommands('settlement-setting', 12)).toEqual(['/settlement-settings', 12]);
  });
});
