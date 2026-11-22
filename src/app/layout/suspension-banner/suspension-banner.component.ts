import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { MY_STORE_PERMISSIONS } from '@features/my-store/my-store.permissions';
import { MyStoreApiService } from '@features/my-store/services/my-store-api.service';
import { MyStoreStore } from '@features/my-store/services/my-store.store';

/**
 * A persistent notice when the platform has suspended this store.
 *
 * It exists because **suspension is otherwise invisible**. A suspended store
 * still authenticates: `Tenant\AuthService::login` rejects a blocked or inactive
 * *admin*, not an inactive tenant, so the operator signs in, sees a working
 * dashboard, and only discovers the problem when customers report an empty
 * storefront. `GET /me/suspension-state` is the only endpoint that says so.
 *
 * The check runs once per session and is deliberately quiet about failure: this
 * is a warning banner, not a feature, and a 403 or a network blip must not
 * produce an error the operator has to dismiss. It also stays hidden while the
 * answer is unknown — a banner that flashes on every cold start is one the
 * operator learns to ignore.
 */
@Component({
  selector: 'app-suspension-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (store.isSuspended()) {
      <div class="suspension-banner" role="alert" data-testid="suspension-banner">
        <i class="ri-error-warning-line" aria-hidden="true"></i>
        <div>
          <strong>{{ 'myStore.suspension.title' | translate }}</strong>
          <p class="mb-0">{{ 'myStore.suspension.description' | translate }}</p>
          <!--
            The reason and remediation strings are English prose from the
            controller, not translation keys, so they sit under the localized
            copy as detail rather than standing in for it.
          -->
          @if (store.suspension()?.remediation; as remediation) {
            <p class="suspension-banner__detail mb-0">{{ remediation }}</p>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .suspension-banner {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      margin: 0 0 20px;
      padding: 14px 18px;
      border: 1px solid var(--appNegativeColor);
      border-radius: var(--appRadiusCard);
      background-color: var(--appNegativeSoftColor);
      color: var(--appHeadingColor);
    }

    .suspension-banner i {
      font-size: var(--cj-text-xl);
      line-height: 1;
      color: var(--appNegativeColor);
    }

    .suspension-banner__detail {
      margin-block-start: 4px;
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-sm);
    }
  `,
})
export class SuspensionBannerComponent {
  private readonly api = inject(MyStoreApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly store = inject(MyStoreStore);

  constructor() {
    // The endpoint is gated on `my-tenant-management.show`; asking without it
    // would spend a request to earn a 403 toast on every page load.
    const admin = this.session.tenantAdmin();
    if (admin?.branch_access_restricted || !this.permissions.has(admin?.role, MY_STORE_PERMISSIONS.show)) {
      return;
    }

    this.api
      .suspensionState()
      .pipe(
        catchError(() => of(undefined)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
