import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { TenantRole } from '@domain/models/tenant-role.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantPermissionsApiService } from '../../services/tenant-permissions-api.service';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TENANT_ROLE_PERMISSIONS } from '../../tenant-roles.permissions';

@Component({
  selector: 'app-tenant-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    InfoCardComponent,
    LocalDateTimePipe,
    PermissionMatrixComponent,
    StatusChipComponent,
  ],
  templateUrl: './tenant-role-detail.component.html',
  styleUrl: './tenant-role-detail.component.scss',
})
export class TenantRoleDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('tenant-role', this.role()?.id));
  private readonly rolesApi = inject(TenantRolesApiService);
  private readonly permissionsApi = inject(TenantPermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly updatePermission = TENANT_ROLE_PERMISSIONS.update;
  readonly destroyPermission = TENANT_ROLE_PERMISSIONS.destroy;
  readonly rolePermissionType = TenantRolePermissionType;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<TenantRole | null>(null);
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly permissionTypeLabels = computed<Readonly<Record<number, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      [TenantRolePermissionType.ALL]: this.i18n.instant('tenantRoles.form.permissionType.all'),
      [TenantRolePermissionType.CUSTOM]: this.i18n.instant(
        'tenantRoles.form.permissionType.custom',
      ),
    };
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.roleId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  reload(): void {
    const id = this.roleId();
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.role.set(null);
      return;
    }
    const isRefresh = this.role()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.role.set(null);
      this.status.set('loading');
    }
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => this.permissionGroups.set(groups),
        error: () => {
          this.permissionGroups.set([]);
          this.toast.error('tenantRoles.detail.permissions.catalogueFailed');
        },
      });
    this.rolesApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            this.role.set(null);
            return;
          }
          this.role.set(role);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.role.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  confirmDelete(role: TenantRole): void {
    this.confirm.run(
      {
        title: 'tenantRoles.delete.title',
        body: 'tenantRoles.delete.prompt',
        bodyParams: { name: role.name, count: role.admins_count },
        confirmLabel: 'tenantRoles.actions.delete',
        destructive: true,
      },
      () => this.rolesApi.destroy(role.id),
      {
        success: 'tenantRoles.delete.success',
        onSuccess: () => this.navigateToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.role.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  backToList(): void {
    this.navigateToList();
  }

  private navigateToList(): void {
    void this.router.navigate(['/tenant-roles']);
  }
}
