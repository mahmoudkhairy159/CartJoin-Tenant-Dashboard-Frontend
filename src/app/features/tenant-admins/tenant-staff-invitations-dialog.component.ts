import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, map } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantBranchStatus } from '@domain/enums/tenant-branch-status';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';
import { TenantRolesApiService } from '@features/tenant-roles/services/tenant-roles-api.service';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { adminPhoneValidators } from '@shared/validators/admin-auth.validators';
import { TenantStaffInvitation, TenantStaffInvitationsApi } from './services/tenant-staff-invitations-api.service';
import { TENANT_ADMIN_PERMISSIONS } from './tenant-admins.permissions';

@Component({
  selector: 'app-tenant-staff-invitations-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, EntitySelectComponent, HasPermissionDirective,
    MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, PaginatorComponent,
    ReactiveFormsModule, TranslatePipe],
  templateUrl: './tenant-staff-invitations-dialog.component.html',
})
export class TenantStaffInvitationsDialogComponent {
  readonly dialog = inject(MatDialogRef<TenantStaffInvitationsDialogComponent>);
  private readonly api = inject(TenantStaffInvitationsApi);
  private readonly roles = inject(TenantRolesApiService);
  private readonly branches = inject(TenantBranchesApiService);
  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly confirm = createConfirmAction();

  readonly permissions = TENANT_ADMIN_PERMISSIONS;
  readonly canAssignBranches = computed(() => {
    const admin = this.session.tenantAdmin();
    return Boolean(admin?.is_owner) && this.permissionService.has(admin?.role, this.permissions.assignBranches);
  });
  readonly branch = new FormControl<number | null>(null);
  readonly selectedBranches = signal<DropdownOption[]>([]);
  readonly branchLimit = 100;
  readonly branchSource: EntitySelectSource = (query) => this.branches.optionsSource({
    ...query, status: TenantBranchStatus.ACTIVE,
  });
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    phone: ['', adminPhoneValidators()],
    role_id: this.fb.control<number | null>(null, Validators.required),
  });
  readonly roleSource: EntitySelectSource = (query) => this.roles.listAll(query).pipe(
    map((page) => page && ({
      ...page,
      items: page.items.map(({ id, name }) => ({ id, name })),
    })),
  );
  readonly page = signal<Paginated<TenantStaffInvitation> | null>(null);
  readonly loading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  constructor() {
    this.load();
  }

  load(page = this.page()?.pagination.current_page ?? 1, perPage = this.page()?.pagination.per_page ?? 15): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.listError.set(null);
    this.api.list(page, perPage).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.page.set(result ?? null);
        this.loading.set(false);
      },
      error: (failure: ApiError) => {
        this.listError.set(failure.message || 'errors.generic');
        this.loading.set(false);
      },
    });
  }

  fieldError(field: 'name' | 'email' | 'phone' | 'role_id'): string | null {
    return fieldError(this.form.controls[field]);
  }

  addBranch(option: DropdownOption | null): void {
    if (!option || this.busy() || !this.canAssignBranches()) return;
    this.selectedBranches.update((items) =>
      items.length < this.branchLimit && !items.some(({ id }) => id === option.id)
        ? [...items, option]
        : items,
    );
    this.branch.reset();
  }

  removeBranch(id: number): void {
    if (this.busy()) return;
    this.selectedBranches.update((items) => items.filter((item) => item.id !== id));
  }

  invite(): void {
    const { role_id, ...contact } = this.form.getRawValue();
    const branchIds = this.selectedBranches().map(({ id }) => id);
    if (branchIds.length > 0 && !this.canAssignBranches()) {
      this.submitState.setFormError('tenantAdmins.invitations.branchPermissionLost');
      return;
    }
    if (!this.submitState.begin(this.form)) return;
    if (role_id === null) {
      this.submitState.finish();
      return;
    }
    this.notice.set(null);
    this.api.invite({
      ...contact,
      role_id,
      ...(branchIds.length > 0 ? { branch_ids: branchIds } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.reset();
        this.selectedBranches.set([]);
        this.branch.reset();
        this.notice.set('tenantAdmins.invitations.sent');
        this.load(1);
      },
      error: (failure: ApiError) => this.submitState.fail(failure, { form: this.form }),
    });
  }

  resend(invite: TenantStaffInvitation): void {
    this.confirmMutation(invite, 'resend', () => this.api.resend(invite.id));
  }

  revoke(invite: TenantStaffInvitation): void {
    this.confirmMutation(invite, 'revoke', () => this.api.revoke(invite.id));
  }

  private confirmMutation(invite: TenantStaffInvitation, action: 'resend' | 'revoke', mutate: () => Observable<unknown>): void {
    const key = `tenantAdmins.invitations.${action}`;
    this.confirm.run(
      { title: key, body: key + 'Prompt', bodyParams: { name: invite.name }, confirmLabel: key, destructive: action === 'revoke' },
      mutate,
      { success: 'tenantAdmins.invitations.updated', onSuccess: () => this.load() },
    );
  }
}
