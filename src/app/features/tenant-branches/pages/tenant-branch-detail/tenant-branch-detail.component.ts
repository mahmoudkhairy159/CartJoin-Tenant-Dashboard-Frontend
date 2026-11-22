import { auditEntityType } from '@shared/utils/entity-destinations';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KeyValuePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { merge, EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { BranchAddressTypeLabels } from '@domain/enums/branch-address-type';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LocationMapComponent } from '@shared/components/location-picker/location-map.component';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import { BranchOperationsDialogComponent } from '../../branch-operations-dialog.component';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';

/** One locale's address text, ready to render. */
interface LocalizedAddress {
  locale: string;
  address: string;
}

@Component({
  selector: 'app-tenant-branch-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    KeyValuePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocationMapComponent,
  ],
  templateUrl: './tenant-branch-detail.component.html',
  styleUrl: './tenant-branch-detail.component.scss',
})
export class TenantBranchDetailComponent {
  readonly auditEntityType = auditEntityType;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions = createTenantBranchActions(this.branchesApi);
  private readonly dialog = inject(MatDialog);
  private readonly reloadRequest = new Subject<void>();

  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesLifecyclePermission = TENANT_BRANCH_PERMISSIONS.lifecycle;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly branch = signal<TenantBranch | null>(null);
  readonly contextTenantId = signal<number | null>(null);
  readonly scopeQueryParams = computed(() => {
    const tenantId = this.contextTenantId();
    return tenantId ? { tenantId } : null;
  });

  /**
   * "Country / State / City", from the names the platform now resolves
   * alongside the ids.
   *
   * Levels that are unset — or that point at a record which has since been
   * deleted, where the relation loads empty and the name comes back `null` —
   * are dropped rather than rendered as a placeholder, so a partially-filled
   * address reads as "Egypt" rather than "Egypt / — / —". Returns `null` when
   * nothing resolved, which collapses the row entirely.
   */
  readonly geographyLabel = computed(() => {
    const address = this.branch()?.address;
    if (!address) {
      return null;
    }

    const parts = [address.country?.name, address.state?.name, address.city?.name].filter(
      (part): part is string => typeof part === 'string' && part.trim() !== '',
    );

    return parts.length > 0 ? parts.join(' / ') : null;
  });

  readonly addressTypeLabel = computed(() => {
    const address = this.branch()?.address;
    if (!address) {
      return null;
    }
    return (
      address.type_label ??
      (address.type === null || address.type === undefined
        ? null
        : BranchAddressTypeLabels[address.type])
    );
  });

  /**
   * The address text per locale. Both are shown side by side rather than only
   * the active locale's: an operator moderating a tenant needs to see that the
   * Arabic address was actually filled in.
   */
  readonly localizedAddresses = computed<readonly LocalizedAddress[]>(() => {
    const translations = this.branch()?.address?.translations;
    if (!translations) {
      return [];
    }

    return Object.entries(translations)
      .filter(([, fields]) => Boolean(fields?.address))
      .map(([locale, fields]) => ({
        locale,
        address: fields?.address ?? '',
      }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.contextTenantId.set(
      positiveIntegerQueryValue(this.route.snapshot?.queryParamMap?.get('tenantId')) ?? null,
    );

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.branch.set(null);
            return EMPTY;
          }

          return merge(this.reloadRequest, dashboardLanguageChanges).pipe(
            startWith(undefined),
            switchMap(() => this.loadBranch(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  confirmDelete(branch: TenantBranch): void {
    this.actions.confirmDelete(branch, {
      onSuccess: () => this.navigateToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  openOperations(branch: TenantBranch): void {
    this.dialog.open<BranchOperationsDialogComponent, TenantBranch, boolean>(BranchOperationsDialogComponent, {
      data: branch,
      panelClass: 'app-dialog-panel',
    }).afterClosed().subscribe((updated) => {
      if (updated) this.reload();
    });
  }

  backToList(): void {
    this.navigateToList();
  }

  private navigateToList(): void {
    const queryParams = this.scopeQueryParams();
    void (queryParams
      ? this.router.navigate(['/tenant-branches'], { queryParams })
      : this.router.navigate(['/tenant-branches']));
  }

  private loadBranch(id: number) {
    const isRefresh = this.branch()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.branch.set(null);
      this.status.set('loading');
    }
    return this.branchesApi.show(id).pipe(
      tap((branch) => {
        if (!branch) {
          this.status.set('not-found');
          this.branch.set(null);
          return;
        }
        this.branch.set(branch);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.branch.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.branch.set(null);
      return true;
    }
    return false;
  }
}
