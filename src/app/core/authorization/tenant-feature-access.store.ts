import { ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, Injectable, computed, effect, inject, input, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { auditTime, filter, fromEvent, merge, timer } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { PermissionService } from './permission.service';

interface TenantCapabilities {
  actions: { key: string; available: boolean; reason: string }[];
  quotas: Partial<Record<'products' | 'staff' | 'vendors', { used: number; limit: number | null; remaining: number | null }>>;
}

interface AccessSnapshot {
  scope: string;
  data: TenantCapabilities;
  expiresAt: number;
}

const ACCESS_REFRESH_MS = 30_000;
const ACCESS_MAX_AGE_MS = 60_000;

export function planDenialKey(reason: string): string {
  switch (reason) {
    case 'not_included': return 'planAccess.notIncluded';
    case 'service_restricted': return 'planAccess.serviceRestricted';
    case 'capacity_exceeded': return 'planAccess.capacity';
    case 'platform_capacity_exceeded': return 'planAccess.platformCapacity';
    case 'marketplace_required': return 'planAccess.marketplace';
    case 'release_unavailable': return 'planAccess.releaseUnavailable';
    case 'master_disabled':
    case 'default_disabled': return 'planAccess.disabled';
    default: return 'planAccess.unavailable';
  }
}

export function planErrorKey(error: ApiError): string | undefined {
  if (error.feature) return planDenialKey(error.feature.reason);
  switch (error.code) {
    case 'capacity_exceeded':
    case 'platform_capacity_exceeded':
    case 'service_restricted':
    case 'marketplace_required': return planDenialKey(error.code);
    default: return undefined;
  }
}

@Injectable({ providedIn: 'root' })
export class TenantFeatureAccessStore {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly revision = signal(0);
  private readonly snapshot = signal<AccessSnapshot | null>(null);
  private expiry: ReturnType<typeof setTimeout> | undefined;
  readonly scope = computed(() => {
    const credential = this.session.credential();
    const admin = this.session.tenantAdmin();
    return credential && admin && !admin.branch_access_restricted
      ? JSON.stringify([credential.sessionId ?? credential.token, admin.tenant_id, admin.id, admin.role])
      : null;
  });
  private readonly current = computed(() => {
    const snapshot = this.snapshot();
    return snapshot?.scope === this.scope() ? snapshot : null;
  });

  constructor() {
    effect((onCleanup) => {
      const scope = this.scope();
      const revision = this.revision();
      if (!scope || this.document.defaultView?.navigator.onLine === false) {
        this.setSnapshot(null);
        return;
      }
      const context = new HttpContext().set(SKIP_GLOBAL_LOADING, true);
      const request = this.api.get<TenantCapabilities>('feature-access', { context }).subscribe({
        next: (data) => {
          if (scope === this.scope() && revision === this.revision()) {
            this.setSnapshot(data && Array.isArray(data.actions)
              ? { scope, data, expiresAt: Date.now() + ACCESS_MAX_AGE_MS }
              : null);
          }
        },
        error: () => {
          if (scope === this.scope() && revision === this.revision()) this.setSnapshot(null);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
    const view = this.document.defaultView;
    if (view) {
      merge(fromEvent(view, 'focus'), fromEvent(view, 'online'), fromEvent(this.document, 'visibilitychange'), timer(ACCESS_REFRESH_MS, ACCESS_REFRESH_MS))
        .pipe(auditTime(100), filter(() => this.document.visibilityState === 'visible' && view.navigator.onLine), takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.refresh());
      fromEvent(view, 'offline')
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          this.setSnapshot(null);
          this.refresh();
        });
    }
    this.destroyRef.onDestroy(() => clearTimeout(this.expiry));
  }

  refresh(): void {
    if (this.scope()) this.revision.update((revision) => revision + 1);
  }

  reason(key: string): string | undefined {
    const snapshot = this.current();
    if (!snapshot || snapshot.expiresAt <= Date.now()) return 'planAccess.verifying';
    const action = snapshot.data.actions.find((candidate) => candidate.key === key);
    return action?.available === true ? undefined : planDenialKey(action?.reason ?? 'unavailable');
  }

  quota(resource: 'products' | 'staff' | 'vendors') {
    return this.current()?.data.quotas?.[resource];
  }

  private setSnapshot(snapshot: AccessSnapshot | null): void {
    clearTimeout(this.expiry);
    this.snapshot.set(snapshot);
    if (snapshot) this.expiry = setTimeout(() => this.snapshot.set(null), ACCESS_MAX_AGE_MS);
  }
}

@Component({
  selector: 'app-plan-action-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  template: `
    @let usage = resource() ? access.quota(resource()!) : null;
    @let reason = access.reason(action());
    @if ((usage?.limit ?? null) !== null || reason) {
      <p [id]="descriptionId()" role="status">
        @if (usage && usage.limit !== null) {
          {{ 'planAccess.usage' | translate: { used: usage.used, limit: usage.limit } }}
        }
        @if (reason) {
          {{ reason | translate }}
          @if (canSeeBilling()) {
            <a routerLink="/subscription">{{ 'planAccess.reviewSubscription' | translate }}</a>
          }
        }
      </p>
    }
  `,
})
export class PlanActionStatusComponent {
  readonly action = input.required<string>();
  readonly descriptionId = input<string | null>(null);
  readonly resource = input<'products' | 'staff' | 'vendors'>();
  readonly access = inject(TenantFeatureAccessStore);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  readonly canSeeBilling = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, 'subscriptions.show'),
  );
}
