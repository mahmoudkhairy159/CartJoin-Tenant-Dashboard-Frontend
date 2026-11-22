import { SellerCommerceComponent } from './seller-commerce.component';
import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, finalize, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PermissionKey } from '@core/authorization/permission-keys';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendor, canTransitionTo } from '@domain/models/tenant-vendor.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabDescriptor,
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  LaravelValidationErrors,
  clearApiErrors,
  fieldError,
  mapLaravelErrorsToForm,
} from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TENANT_VENDOR_PERMISSIONS } from '../../tenant-vendors.permissions';
import { TenantVendorsApiService } from '../../services/tenant-vendors-api.service';
import { commissionLabel, tenantVendorStatusVariant } from '../tenant-vendor-views';

/** One offerable status move: what it is called, what it needs, what it does. */
interface StatusAction {
  target: TenantVendorStatus;
  labelKey: string;
  promptKey: string;
  permission: PermissionKey;
  icon: string;
  destructive: boolean;
}

/**
 * Every move the backend implements, in the order a store would reach for them.
 * Which of these is offered depends on the current status and the role.
 */
const STATUS_ACTIONS: readonly StatusAction[] = [
  {
    target: TenantVendorStatus.APPROVED,
    labelKey: 'tenantVendors.actions.approve',
    promptKey: 'tenantVendors.transitions.approvePrompt',
    permission: TENANT_VENDOR_PERMISSIONS.approve,
    icon: 'ri-check-line',
    destructive: false,
  },
  {
    target: TenantVendorStatus.SUSPENDED,
    labelKey: 'tenantVendors.actions.suspend',
    promptKey: 'tenantVendors.transitions.suspendPrompt',
    permission: TENANT_VENDOR_PERMISSIONS.suspend,
    icon: 'ri-pause-circle-line',
    destructive: true,
  },
  {
    target: TenantVendorStatus.PENDING,
    labelKey: 'tenantVendors.actions.markPending',
    promptKey: 'tenantVendors.transitions.pendingPrompt',
    permission: TENANT_VENDOR_PERMISSIONS.pending,
    icon: 'ri-time-line',
    destructive: false,
  },
  {
    target: TenantVendorStatus.REJECTED,
    labelKey: 'tenantVendors.actions.reject',
    promptKey: 'tenantVendors.transitions.rejectPrompt',
    permission: TENANT_VENDOR_PERMISSIONS.reject,
    icon: 'ri-close-circle-line',
    destructive: true,
  },
];

/**
 * One vendor's standing with this store.
 *
 * **Only legal moves are offered.** The backend's state machine allows
 * pending → approved or rejected, approved → suspended, and suspended →
 * approved or pending; everything else is a 422. Rendering all four buttons and
 * letting the server refuse would teach the operator nothing, so the map in
 * `tenant-vendor.model.ts` decides what appears.
 *
 * Rejection is called out as terminal, because nothing in the state machine
 * leads back out of it and the button otherwise looks like the reversible
 * neighbour of suspend.
 *
 * Each move carries optional notes, kept on the association as the reason for
 * the most recent change.
 */
@Component({
  selector: 'app-tenant-vendor-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SellerCommerceComponent,
    PlanActionStatusComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './tenant-vendor-detail.component.html',
  styleUrl: './tenant-vendor-detail.component.scss',
})
export class TenantVendorDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TenantVendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private readonly confirm = createConfirmAction();

  readonly access = inject(TenantFeatureAccessStore);
  readonly approvedStatus = TenantVendorStatus.APPROVED;
  readonly permissionsMap = TENANT_VENDOR_PERMISSIONS;

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-store-2-line' },
  ];

  readonly status = signal<PageStatus>('loading');
  /** A re-read of a record already on screen dims the body; it never replaces it. */
  readonly refreshing = signal(false);
  readonly loadError = signal('errors.generic');
  readonly vendor = signal<TenantVendor | null>(null);
  readonly vendorId = signal<number | null>(null);
  readonly savingCommission = signal(false);
  readonly commissionError = signal<string | null>(null);

  readonly statusVariant = tenantVendorStatusVariant;
  readonly dash = translatedComputed(() => this.i18n.instant('tenantVendors.emptyValue'));

  readonly statusLabel = computed(() => {
    const current = this.vendor();
    return current ? this.i18n.instant(`tenantVendors.statuses.${current.status}`) : '';
  });

  readonly commission = computed(() => {
    const current = this.vendor();
    return current ? commissionLabel(current, this.dash()) : this.dash();
  });

  readonly isRejected = computed(() => this.vendor()?.status === TenantVendorStatus.REJECTED);

  /** Legal from here, and granted to this role. Both, or the button is absent. */
  readonly availableActions = computed<readonly StatusAction[]>(() => {
    const current = this.vendor();
    if (!current) {
      return [];
    }
    const role = this.session.tenantAdmin()?.role;
    return STATUS_ACTIONS.filter(
      (action) =>
        canTransitionTo(current.status, action.target) &&
        this.permissions.has(role, action.permission),
    );
  });

  readonly approvedAt = computed(() =>
    formatBackendUtcDateTime(this.vendor()?.approved_at ?? null, this.locale, 'long', this.dash()),
  );

  readonly firstApprovedAt = computed(() =>
    formatBackendUtcDateTime(
      this.vendor()?.first_approved_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  /** `decimal:0,2` server-side, so the pattern matches exactly that. */
  readonly commissionForm = this.fb.group({
    commission_percentage: [
      '',
      [Validators.required, Validators.pattern(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/)],
    ],
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.vendorId.set(id);
      if (id === null) {
        this.status.set('not-found');
        this.refreshing.set(false);
        this.vendor.set(null);
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.vendorId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/tenant-vendors']);
  }

  /**
   * Runs one status move.
   *
   * An illegal edge is a **422** with the reason, not a 404 — a concurrent
   * writer can make a move illegal between the page loading and the button
   * being pressed — so the server's message is surfaced and the page reloaded
   * to show what the state actually is now.
   */
  runAction(action: StatusAction): void {
    if (action.target === this.approvedStatus && this.access.reason('tenant.vendors.approve')) return;
    const id = this.vendorId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: action.labelKey,
        body: action.promptKey,
        bodyParams: { name: this.vendor()?.vendor?.name ?? `#${this.vendor()?.vendor_id}` },
        confirmLabel: action.labelKey,
        destructive: action.destructive,
      },
      () => this.requestFor(action.target, id),
      {
        success: 'tenantVendors.transitions.success',
        onSuccess: () => { this.access.refresh(); this.load(id); },
        onError: (error) => {
          if (error.statusCode === 422) {
            this.toast.error(planErrorKey(error) ?? (error.message || 'tenantVendors.transitions.illegal'));
            this.load(id);
            return true;
          }
          return false;
        },
      },
    );
  }

  saveCommission(): void {
    const id = this.vendorId();
    if (id === null || this.savingCommission()) {
      return;
    }

    // A previous verdict must not survive the next attempt.
    clearApiErrors(this.commissionForm);
    this.commissionForm.markAllAsTouched();
    if (this.commissionForm.invalid) {
      this.commissionError.set('tenantVendors.commission.errors.invalid');
      return;
    }

    this.commissionError.set(null);
    this.savingCommission.set(true);

    this.api
      .updateVendorCommission(
        id,
        { commission_percentage: this.commissionForm.getRawValue().commission_percentage },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingCommission.set(false);
          this.commissionForm.markAsPristine();
          this.toast.success('tenantVendors.commission.saved');
          // The route answers with a message, so the new value has to be read
          // back rather than assumed.
          this.load(id);
        },
        error: (error: ApiError) => {
          this.savingCommission.set(false);
          // `UpdateTenantVendorCommissionRequest` validates exactly one key,
          // `commission_percentage` — so a 422 marks the control rather than
          // only the panel, and the summary is kept for everything else.
          const mapped =
            error.statusCode === 422 && error.errors
              ? mapLaravelErrorsToForm(
                  this.commissionForm,
                  error.errors as LaravelValidationErrors,
                  { fallbackMessage: 'tenantVendors.commission.errors.invalid' },
                )
              : null;
          this.commissionError.set(
            mapped && mapped.mapped.length > 0 && mapped.unmapped.length === 0
              ? null
              : error.message || 'errors.generic',
          );
        },
      });
  }

  /** The message for the commission control, local rule or server verdict. */
  commissionControlError(): string | null {
    return fieldError(this.commissionForm.controls.commission_percentage, {
      pattern: 'tenantVendors.commission.errors.invalid',
    });
  }

  private requestFor(target: TenantVendorStatus, id: number): Observable<void | undefined> {
    switch (target) {
      case TenantVendorStatus.APPROVED:
        return this.api.approveVendor(id);
      case TenantVendorStatus.SUSPENDED:
        return this.api.suspendVendor(id);
      case TenantVendorStatus.PENDING:
        return this.api.markVendorPending(id);
      case TenantVendorStatus.REJECTED:
        return this.api.rejectVendor(id);
      default:
        return of(undefined);
    }
  }

  /**
   * A first read of a record replaces the page with the loading block; a
   * re-read of the record already on screen — after a status move, after the
   * commission is saved — only dims it, because collapsing a page the operator
   * is reading is a worse answer than a moment of dimming.
   */
  private load(id: number): void {
    this.recordRead?.unsubscribe();

    const isRefresh = this.vendor()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.vendor.set(null);
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showVendor(id)
      .pipe(
        tap((vendor) => {
          if (!vendor) {
            this.status.set('not-found');
            this.vendor.set(null);
            return;
          }
          this.vendor.set(vendor);
          this.commissionForm.patchValue({
            commission_percentage: String(vendor.commission_percentage ?? ''),
          });
          this.commissionForm.markAsPristine();
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.vendor.set(null);
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
