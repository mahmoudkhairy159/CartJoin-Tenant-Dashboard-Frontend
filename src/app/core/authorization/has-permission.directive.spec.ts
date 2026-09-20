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

/**
 * A structural directive that is used in a template but missing from the
 * component's `imports` array **does nothing** — Angular renders the element
 * unconditionally. For `*appHasPermission` that means the gate fails *open*:
 * the action appears for a role that should never see it.
 *
 * The compiler does say so (NG8116), but only as a warning in a build log
 * thousands of lines long, and `ng test` still passes. This turns it into a
 * failure. It caught `commission-rule-list`, where both the pre-existing usage
 * and a newly added one were silently inert.
 *
 * Mentions inside HTML comments are stripped first: several templates
 * deliberately document *why* they carry no gate ("the whole screen is
 * `commission.manage`"), and those must not be read as usages.
 */
describe('appHasPermission usage', () => {
  const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.html'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  it('is imported by every component whose template uses it', () => {
    const inert: string[] = [];

    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.html')) continue;

      const markup = source.replace(/<!--[\s\S]*?-->/g, '');
      if (!/\*appHasPermission|\[appHasPermission\]/.test(markup)) continue;

      const component = sources[path.replace(/\.html$/, '.ts')];
      // An inline-template component has no sibling .ts to check.
      if (component === undefined) continue;
      if (!component.includes('HasPermissionDirective')) inert.push(path);
    }

    expect(inert).toEqual([]);
  });
});
