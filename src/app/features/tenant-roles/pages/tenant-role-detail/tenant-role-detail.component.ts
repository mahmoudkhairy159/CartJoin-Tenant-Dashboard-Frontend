import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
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
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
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
    LifecycleCardComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    InfoCardComponent,
    EmptyStateComponent,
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

  /**
   * The role's granted keys, grouped by the catalogue and labelled — a read
   * screen shows what the role *has*, not the whole catalogue with a few boxes
   * ticked.
   *
   * A CUSTOM role can legitimately hold a key the catalogue does not describe:
   * `currencies.show` is enforced by the backend but ships no `tenant_acl.php`
   * entry, so `GET /permissions` never returns it. Those fall into a trailing
   * "unknown" group under their raw key rather than being silently dropped.
   */
  readonly groupedCustomPermissions = computed(() => {
    const keys = new Set<string>(this.role()?.permissions ?? []);
    if (keys.size === 0) {
      return [];
    }

    const grouped = this.permissionGroups()
      .map((group) => ({
        label: group.label,
        permissions: group.permissions.filter((permission) => keys.has(String(permission.key))),
      }))
      .filter((group) => group.permissions.length > 0);

    const known = new Set(
      grouped.flatMap((group) => group.permissions.map((item) => String(item.key))),
    );
    const unknown = [...keys].filter((key) => !known.has(key)).map((key) => ({ key, label: key }));
    if (unknown.length > 0) {
      grouped.push({
        label: this.i18n.instant('tenantRoles.form.permissions.unknownGroup'),
        permissions: unknown,
      });
    }

    return grouped;
  });

  readonly permissionLabelMap = computed<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(
      this.permissionGroups().flatMap((group) =>
        group.permissions.map((permission) => [String(permission.key), permission.label]),
      ),
    ),
  );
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
