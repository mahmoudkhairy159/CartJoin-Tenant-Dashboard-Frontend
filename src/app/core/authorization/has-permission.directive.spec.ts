import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HasPermissionDirective } from './has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { tenantAdminWithPermissions } from '../../../testing/session.stub';

@Component({
  standalone: true,
  imports: [HasPermissionDirective],
  template: `<p *appHasPermission="'dashboard.show'">Allowed</p>`,
})
class HostComponent {}

describe('HasPermissionDirective', () => {
  it('renders only when the session role grants the key', () => {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(
      HostComponent,
    );
    const session = TestBed.inject(SessionStore);

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Allowed');

    session.setTenantAdmin(tenantAdminWithPermissions(['dashboard.show']));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Allowed');
  });

  it('hides the element when the role holds a different key', () => {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(
      HostComponent,
    );

    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions(['orders.show']));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Allowed');
  });
});
