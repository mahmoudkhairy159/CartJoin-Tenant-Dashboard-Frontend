import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { auditEntityType } from '@shared/utils/entity-destinations';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { personInitials } from '@shared/utils/person-initials';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { TENANT_ADMIN_PERMISSIONS } from '../../tenant-admins.permissions';
import { createTenantAdminActions } from '../../tenant-admin-actions';
import { StaffBranchAccessDialogComponent } from '../../staff-branch-access-dialog.component';

@Component({
  selector: 'app-tenant-admin-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    MatMenuModule,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    DatePipe,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './tenant-admin-detail.component.html',
})
export class TenantAdminDetailComponent {
  readonly auditEntityType = auditEntityType;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly adminsApi = inject(TenantAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  readonly access = inject(TenantFeatureAccessStore);
  private readonly actions = createTenantAdminActions(this.adminsApi);
  private readonly dialog = inject(MatDialog);
  private readonly session = inject(SessionStore);
  readonly isOwner = computed(() => Boolean(this.session.tenantAdmin()?.is_owner));

  openBranchAccess(admin: TenantAdmin): void {
    this.dialog.open<StaffBranchAccessDialogComponent, TenantAdmin, boolean>(StaffBranchAccessDialogComponent, {
      data: admin,
      panelClass: 'app-dialog-panel',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((updated) => {
      if (updated) this.reload();
    });
  }

  readonly updatePermission = TENANT_ADMIN_PERMISSIONS.update;
  readonly destroyPermission = TENANT_ADMIN_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly admin = signal<TenantAdmin | null>(null);
  readonly initials = computed(() => personInitials(this.admin()?.name ?? ''));

  /**
   * "Country / State / City", from the names the platform resolves alongside
   * the stored ids.
   *
   * Levels that are unset — or that point at a record which has since been
   * deleted, where the relation loads empty and the name comes back `null` —
   * are dropped rather than rendered as a placeholder, so a partially-filled
   * address reads as "Egypt" rather than "Egypt / — / —". `null` here falls
   * through to the screen's own empty-value copy.
   */
  readonly geographyLabel = computed<string | null>(() => {
    const address = this.admin()?.address;
    if (!address) {
      return null;
    }

    const parts = [address.country_name, address.state_name, address.city_name].filter(
      (part): part is string => typeof part === 'string' && part.trim() !== '',
    );

    return parts.length > 0 ? parts.join(' / ') : null;
  });
  readonly activeLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('tenantAdmins.status.inactive'),
      1: this.i18n.instant('tenantAdmins.status.active'),
    };
  });
  readonly blockedLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('tenantAdmins.status.notBlocked'),
      1: this.i18n.instant('tenantAdmins.status.blocked'),
    };
  });
  readonly addressTypeLabels = computed<Readonly<Record<TenantAdminAddressType, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      [TenantAdminAddressType.HOME]: this.i18n.instant('tenantAdmins.form.addressTypes.home'),
      [TenantAdminAddressType.WORK]: this.i18n.instant('tenantAdmins.form.addressTypes.work'),
      [TenantAdminAddressType.OFFICE]: this.i18n.instant('tenantAdmins.form.addressTypes.office'),
      [TenantAdminAddressType.OTHER]: this.i18n.instant('tenantAdmins.form.addressTypes.other'),
    };
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  reload(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.admin.set(null);
      return;
    }
    const isRefresh = this.admin()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.admin.set(null);
      this.status.set('loading');
    }
    this.adminsApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            this.admin.set(null);
            return;
          }
          this.admin.set(admin);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.admin.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  confirmDeactivate(admin: TenantAdmin): void {
    this.actions.confirmDeactivate(admin, { onSuccess: () => { this.access.refresh(); this.reload(); } });
  }

  confirmActivate(admin: TenantAdmin): void {
    if (this.access.reason('tenant.staff.activate')) return;
    this.actions.confirmActivate(admin, { onSuccess: () => { this.access.refresh(); this.reload(); } });
  }

  confirmDelete(admin: TenantAdmin): void {
    this.actions.confirmDelete(admin, {
      onSuccess: () => this.navigateToList(),
      onError: (error) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.admin.set(null);
          return true;
        }
        return false;
      },
    });
  }

  backToList(): void {
    this.navigateToList();
  }

  private navigateToList(): void {
    void this.router.navigate(['/tenant-admins']);
  }

  value(value: string | number | null | undefined): string | number {
    return value ?? this.i18n.instant('tenantAdmins.detail.emptyValue');
  }

  addressTypeLabel(type: TenantAdminAddressType): string {
    return this.addressTypeLabels()[type];
  }
}
