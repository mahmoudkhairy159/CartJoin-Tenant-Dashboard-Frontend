import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { PermissionMatrixComponent } from './permission-matrix.component';

const ADMINS_SHOW = 'tenant-admins.show' satisfies PermissionKey;
const ROLES_SHOW = 'tenant-roles.show' satisfies PermissionKey;
const ROLES_DESTROY = 'tenant-roles.destroy' satisfies PermissionKey;
const UNKNOWN_PERMISSION = 'unknown.permission';

describe('PermissionMatrixComponent', () => {
  let fixture: ComponentFixture<PermissionMatrixComponent>;
  let component: PermissionMatrixComponent;
  let emitted: Array<readonly string[]>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PermissionMatrixComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();

    fixture = TestBed.createComponent(PermissionMatrixComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.selectionChange.subscribe((keys) => emitted.push(keys));
    fixture.componentRef.setInput('groups', groups);
    fixture.componentRef.setInput('selectedKeys', [ROLES_SHOW]);
    fixture.componentRef.setInput('selectAllLabel', 'Select all');
    fixture.componentRef.setInput('unknownGroupLabel', 'Other permissions');
    fixture.detectChanges();
  });

  it('renders groups and permissions from the catalogue structure', () => {
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Roles');
    expect(text).toContain('Show roles');
    expect(text).toContain('Delete roles');
    expect(text).toContain('Admins');
    expect(text).toContain('Show admins');
  });

  it('names each group select-all control after its group', () => {
    const labels = fixture.nativeElement.querySelectorAll(
      '.permission-matrix__group-actions mat-checkbox input',
    );

    expect(labels.length).toBeGreaterThan(1);
    expect(labels[0].getAttribute('aria-label')).toBe('Select all — Roles');
    expect(labels[1].getAttribute('aria-label')).toBe('Select all — Admins');
  });

  it('selects all permissions in a group without parsing permission keys', () => {
    component.toggleGroup(rolesGroup, true);

    expect(emitted[0]).toEqual([ROLES_SHOW, ROLES_DESTROY]);
  });

  it('preserves unknown selected keys when a known group changes', () => {
    fixture.componentRef.setInput('selectedKeys', [UNKNOWN_PERMISSION]);
    fixture.detectChanges();

    component.toggleGroup(rolesGroup, true);

    expect(emitted[0]).toEqual([UNKNOWN_PERMISSION, ROLES_SHOW, ROLES_DESTROY]);
  });

  it('emits a distinct selected-key array', () => {
    component.togglePermission(ROLES_SHOW, true);

    expect(emitted[0]).toEqual([ROLES_SHOW]);
  });
});

const rolesGroup: PermissionGroupView = {
  slug: 'roles',
  label: 'Roles',
  permissions: [
    { key: ROLES_SHOW, label: 'Show roles' },
    { key: ROLES_DESTROY, label: 'Delete roles' },
  ],
};

const groups: readonly PermissionGroupView[] = [
  rolesGroup,
  {
    slug: 'admins',
    label: 'Admins',
    permissions: [{ key: ADMINS_SHOW, label: 'Show admins' }],
  },
];
