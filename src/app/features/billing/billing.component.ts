import { DecimalPipe } from '@angular/common';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { MatDialog } from '@angular/material/dialog';
import { catchError, exhaustMap, map, Observable, of, Subscription, take, takeWhile, timer } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { BillingInvoiceStatus } from '@domain/enums/billing-invoice-status';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { StatusChipVariant } from '@shared/components/status-chip/enum-colors';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import type { DropdownOption } from '@domain/models/dropdown-option.model';
import { BillingApiService, type AutomaticRenewalState, type CapacityPacks } from './billing-api.service';
import { BillingNotificationSettingsComponent } from './billing-notification-settings.component';
import { BillingCurrentPlanComponent } from './billing-current-plan.component';
import {
  BillingOverview,
  BillingPage,
  BillingPlan,
  billingPlanName,
  billingPlanOptions,
  BillingQuote,
  BillingInvoice,
  SetupReadiness,
} from './billing.models';

type BillingSection = 'overview' | 'plans' | 'invoices' | 'readiness';
type SectionState = 'loading' | 'ready' | 'error';

interface QuoteReview {
  quote: BillingQuote;
  offer: BillingPlan;
  baseOffer?: BillingPlan;
  key: string;
}

@Component({
  selector: 'app-billing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    DecimalPipe,
    FormsModule,
    MatCardModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
    BillingCurrentPlanComponent,
    BillingNotificationSettingsComponent,
    ActionButtonComponent,
    AlertComponent,
    SkeletonComponent,
    StatusChipComponent,
    EntitySelectComponent,
    PaginatorComponent,
  ],
  templateUrl: './billing.component.html',
  styleUrl: './billing.component.scss',
})
export class BillingComponent {
  private readonly api = inject(BillingApiService);
  private readonly access = inject(TenantFeatureAccessStore);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly sections = signal<Record<BillingSection, SectionState>>({
    overview: 'loading',
    plans: 'loading',
    invoices: 'loading',
    readiness: 'loading',
  });
  readonly busy = signal(false);
  readonly automaticRenewalState = signal<AutomaticRenewalState | null>(null);
  readonly capacityPacks = signal<CapacityPacks | null>(null);
  readonly renewalControlsAvailable = computed(() =>
    this.earlyRenewalAvailable() ||
    !!this.automaticRenewalState()?.enabled ||
    !!this.capacityPacks()?.offers.length ||
    !!this.capacityPacks()?.current.length,
  );
  staffPack: number | null = null;
  branchPack: number | null = null;
  readonly paymentReturnInvoice = signal<BillingInvoice | null>(null);
  readonly actionErrors = signal<string[]>([]);
  readonly confirmRetry = signal(false);
  readonly expired = signal(false);
  readonly saved = signal(false);
  readonly overview = signal<BillingOverview | null>(null);
  readonly planResults = signal<BillingPage<BillingPlan> | null>(null);
  readonly plans = computed(() => this.planResults()?.items ?? []);
  readonly invoiceResults = signal<BillingPage<BillingInvoice> | null>(null);
  readonly invoices = computed(() => this.invoiceResults()?.items ?? []);
  readonly readiness = signal<SetupReadiness | null>(null);
  readonly review = signal<QuoteReview | null>(null);
  readonly resources = ['products', 'vendors', 'staff', 'branches', 'orders'] as const;
  readonly isOwner = computed(() => Boolean(this.session.tenantAdmin()?.is_owner));
  readonly cycles = BillingCycle;
  readonly invoiceStatuses = BillingInvoiceStatus;
  /** Invoice state → chip tone: pending waits, paid is done, void is inert, failed needs action. */
  readonly invoiceStatusVariant: Readonly<Record<number, StatusChipVariant>> = {
    [BillingInvoiceStatus.PENDING]: 'warning',
    [BillingInvoiceStatus.PAID]: 'success',
    [BillingInvoiceStatus.VOID]: 'muted',
    [BillingInvoiceStatus.FAILED]: 'danger',
  };
  readonly selectedPlan = signal<number | null>(null);
  private readonly selectedOffer = signal<BillingPlan | undefined>(undefined);
  readonly offer = computed(() => this.plans().find((plan) => plan.id === this.selectedPlan())
    ?? (this.selectedOffer()?.id === this.selectedPlan() ? this.selectedOffer() : undefined));
  readonly planSource: EntitySelectSource = (query) => {
    const firstPage = this.planResults();
    const cached = firstPage && !query.search && (query.page ?? 1) === 1 &&
      firstPage.pagination?.per_page === query.per_page;
    const source = cached ? of(firstPage) : this.api.plans(query);
    return source.pipe(map((page) => billingPlanOptions(page ?? undefined, (plan) => this.planLabel(plan))));
  };
  private readonly reads: Partial<Record<BillingSection, Subscription>> = {};
  private reviewTimer?: ReturnType<typeof setTimeout>;
  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.reviewTimer));
    this.load();
    const reference = new URLSearchParams(globalThis.location?.search ?? '').get('payment_return');
    if (reference && /^[0-9a-f-]{36}$/i.test(reference)) {
      timer(0, 5000).pipe(
        take(24),
        exhaustMap(() => this.api.paymentReturn(reference).pipe(catchError(() => of(null)))),
        takeWhile((invoice) => !invoice || invoice.status === BillingInvoiceStatus.PENDING, true),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe((invoice) => {
        if (invoice) {
          this.paymentReturnInvoice.set(invoice);
          if (invoice.status !== BillingInvoiceStatus.PENDING) {
            this.loadOverview();
            this.loadInvoices();
          }
        }
      });
    }
    effect((onCleanup) => {
      const access = this.overview()?.service_access;
      if (!access || !access.access_ends_at || !access.new_sales_allowed) return;
      const delay = Date.parse(access.access_ends_at) - Date.now();
      if (!Number.isFinite(delay) || delay < 0 || delay > 2_147_483_000) return;
      const timer = setTimeout(() => this.loadOverview(), delay + 50);
      onCleanup(() => clearTimeout(timer));
    });
    let language = this.i18n.language();
    effect(() => {
      const next = this.i18n.language();
      if (next !== language) {
        language = next;
        untracked(() => this.load());
      }
    });
  }
  private loadRenewalOptions(): void {
    this.api.automaticRenewal().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (state) => this.automaticRenewalState.set(state ?? null), error: () => {},
    });
    this.api.capacityPacks().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (packs) => {
        this.capacityPacks.set(packs ?? null);
        const selected = packs?.pending ?? packs?.current ?? [];
        this.staffPack = selected.find((pack) => pack.resource === 'staff')?.id ?? null;
        this.branchPack = selected.find((pack) => pack.resource === 'branches')?.id ?? null;
      },
      error: () => {},
    });
  }

  changeAutomaticRenewal(enabled: boolean, invoiceId?: number): void {
    if (this.busy()) return;
    this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data: {
        title: 'billing.automaticRenewalTitle',
        body: enabled ? 'billing.automaticRenewalConsent' : 'billing.automaticRenewalDisable',
        confirmLabel: enabled ? 'billing.automaticRenewalEnable' : 'billing.automaticRenewalDisable',
      },
      panelClass: 'app-dialog-panel',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((confirmed) => {
      if (confirmed) this.write(this.api.setAutomaticRenewal(enabled, invoiceId));
    });
  }

  saveCapacityPacks(): void {
    if (this.busy()) return;
    const ids = [this.staffPack, this.branchPack].filter((id): id is number => id !== null);
    this.write(this.api.setCapacityPacks(ids));
  }

  downloadReceipt(invoice: BillingInvoice): void {
    this.api.receipt(invoice.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = invoice.number + '.csv';
        link.click();
        URL.revokeObjectURL(link.href);
      },
      error: () => this.actionErrors.set(['billing.error']),
    });
  }

  earlyRenewal(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionErrors.set([]);
    this.api.renew().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.load(); },
      error: (error: ApiError) => { this.busy.set(false); this.actionErrors.set([error.message]); },
    });
  }
  earlyRenewalAvailable(): boolean {
    const term = this.overview()?.subscription;
    if (!term || term.cancel_at_period_end || this.overview()?.service_access?.state !== 'active') return false;
    const remaining = Date.parse(term.period_ends_at) - Date.now();
    return remaining > 0 && remaining <= 7 * 86400_000;
  }
  load(): void {
    this.loadOverview();
    this.loadPlans();
    this.loadInvoices();
    this.loadReadiness();
    this.loadRenewalOptions();
  }
  loadOverview(): void {
    this.loadSection('overview', this.api.overview(), (data) => this.overview.set(data ?? null));
  }
  loadPlans(): void {
    this.loadSection('plans', this.api.plans(), (data) => this.planResults.set(data ?? null));
  }
  loadInvoices(page = this.invoiceResults()?.pagination.current_page ?? 1, perPage = this.invoiceResults()?.pagination.per_page): void {
    this.loadSection('invoices', this.api.invoices(page, perPage), (data) => this.invoiceResults.set(data ?? null));
  }
  loadReadiness(): void {
    this.loadSection('readiness', this.api.readiness(), (data) => this.readiness.set(data ?? null));
  }
  private loadSection<T>(
    section: BillingSection,
    source: Observable<T>,
    receive: (data: T) => void,
  ): void {
    this.reads[section]?.unsubscribe();
    this.sections.update((state) => ({ ...state, [section]: 'loading' }));
    this.reads[section] = source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        receive(data);
        this.sections.update((state) => ({ ...state, [section]: 'ready' }));
      },
      error: () => this.sections.update((state) => ({ ...state, [section]: 'error' })),
    });
  }
  planName(plan: BillingPlan): string {
    return billingPlanName(plan, this.i18n.language());
  }
  readonly steps = computed(() =>
    Object.entries(this.readiness()?.steps ?? {}).map(([key, complete]) => ({ key, complete })),
  );
  readonly remainingSteps = computed(() => this.steps().filter(({ complete }) => !complete));
  readonly completedSteps = computed(() => this.steps().length - this.remainingSteps().length);
  limit(
    resource: (typeof this.resources)[number],
    plan = this.overview()?.subscription?.plan,
  ): number | null {
    return plan?.[`max_${resource}`] ?? null;
  }
  featureLabel(key: string, plan?: BillingPlan): string {
    if (!plan) return key;
    const current = this.overview()?.subscription?.plan;
    const refreshed =
      current?.id === plan.id ? current : this.plans().find(({ id }) => id === plan.id);
    return (
      refreshed?.feature_details?.find((feature) => feature.key === key)?.label ??
      plan.feature_details?.find((feature) => feature.key === key)?.label ??
      key
    );
  }
  selectPlanOption(option: DropdownOption | null): void {
    if (option && 'plan' in option) this.selectedOffer.set(option.plan as BillingPlan);
    this.selectPlan(option?.id ?? null);
  }

  private planLabel(plan: BillingPlan): string {
    const arabic = this.i18n.language() === 'ar';
    const annual = plan.billing_cycle === BillingCycle.ANNUAL;
    const period = annual ? (arabic ? 'سنوي' : 'Annual') : (arabic ? 'شهري' : 'Monthly');
    const mode = plan.is_test ? (arabic ? ' · تجريبي' : ' · Test') : '';
    return `${this.planName(plan)} · v${plan.version} · ${formatMoney(plan.price, 'en', plan.currency_code)} · ${period}${mode}`;
  }
  selectPlan(id: number | null): void {
    if (this.busy() || this.confirmRetry()) return;
    this.selectedPlan.set(id);
    this.clearReview();
    this.actionErrors.set([]);
    this.saved.set(false);
  }
  getQuote(): void {
    const offer = this.offer();
    if (!offer || this.busy() || this.confirmRetry() || this.sections().plans !== 'ready') return;
    this.clearReview();
    this.busy.set(true);
    this.actionErrors.set([]);
    this.saved.set(false);
    this.api
      .quote(offer.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          this.busy.set(false);
          if (!q || q.plan_id !== offer.id) {
            this.actionErrors.set(['billing.error']);
            return;
          }
          const current = this.overview()?.subscription?.plan;
          const baseOffer = !q.base_plan_id || current?.id === q.base_plan_id ? current : undefined;
          this.review.set({ quote: q, offer, baseOffer, key: crypto.randomUUID() });
          const remaining = Date.parse(q.expires_at) - Date.now();
          this.expired.set(remaining <= 0);
          if (remaining > 0) this.reviewTimer = setTimeout(() => this.expired.set(true), remaining);
        },
        error: (error: ApiError) => this.handleFailure(error),
      });
  }
  enroll(): void {
    const offer = this.offer();
    if (offer && this.sections().plans === 'ready') this.write(this.api.enroll(offer.id));
  }
  confirmQuote(): void {
    const review = this.review();
    if (!review || (this.expired() && !this.confirmRetry())) return;
    this.write(this.api.confirm(review.quote.quote_id, review.key), true);
  }
  testPay(invoice: BillingInvoice, succeeded: boolean): void {
    this.write(this.api.testPayment(invoice.id, succeeded, crypto.randomUUID()));
  }
  startLivePayment(invoice: BillingInvoice): void {
    if (this.busy() || this.confirmRetry() || !invoice.live_payment_available) return;
    this.busy.set(true);
    this.actionErrors.set([]);
    this.api.paymentSession(invoice.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => {
        this.busy.set(false);
        const redirect = session ? this.paymentRedirect(session.redirect_url) : null;
        if (redirect) location.assign(redirect.href);
        else this.actionErrors.set(['billing.livePaymentUnavailable']);
      },
      error: (failure: ApiError) => {
        this.busy.set(false);
        this.actionErrors.set([failure.message || 'billing.livePaymentUnavailable']);
        this.loadInvoices();
      },
    });
  }

  launch(): void {
    if (this.busy() || this.confirmRetry() || !this.isOwner() || !this.readiness()?.can_launch) return;
    const data: ConfirmDialogData = { title: 'billing.launch', body: 'billing.launchPrompt', confirmLabel: 'billing.launch' };
    this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent,
      { data, panelClass: 'app-dialog-panel' },
    ).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((confirmed) => {
      if (confirmed) this.write(this.api.launch());
    });
  }

  private paymentRedirect(value: string): URL | null {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  }
  cancelChange(): void {
    this.write(this.api.cancelChange());
  }

  /**
   * Scheduling (or revoking) the end-of-period cancellation asks first — it is
   * a one-way-looking billing change and the toggle label can be stale if
   * another admin got there first, so the dialog states which of the two will
   * actually be sent and the write only runs on an explicit confirm.
   */
  cancel(): void {
    if (this.busy() || this.confirmRetry()) return;
    const revoking = this.overview()?.subscription?.cancel_at_period_end === true;
    const data: ConfirmDialogData = revoking
      ? {
          title: 'billing.revokeCancelTitle',
          body: 'billing.revokeCancelPrompt',
          confirmLabel: 'billing.revokeCancel',
        }
      : {
          title: 'billing.cancelTitle',
          body: 'billing.cancelPrompt',
          confirmLabel: 'billing.cancelAtEnd',
          destructive: true,
        };
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data,
        panelClass: 'app-dialog-panel',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.write(this.api.cancel(!revoking));
        }
      });
  }
  private write(operation: Observable<unknown>, confirming = false): void {
    if (this.busy() || (this.confirmRetry() && !confirming)) return;
    this.busy.set(true);
    this.actionErrors.set([]);
    this.saved.set(false);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.saved.set(true);
        this.clearReview();
        this.confirmRetry.set(false);
        this.access.refresh();
        this.load();
      },
      error: (error: ApiError) => this.handleFailure(error, confirming),
    });
  }
  private handleFailure(error: ApiError, confirming = false): void {
    this.busy.set(false);
    const { code, ...fields } = error.errors ?? {};
    const messages = Object.values(fields).flat();
    if (confirming) {
      const uncertain =
        error.statusCode === 0 ||
        error.statusCode === 408 ||
        error.statusCode === 409 ||
        error.statusCode >= 500 ||
        (this.confirmRetry() && [401, 403, 429].includes(error.statusCode));
      this.confirmRetry.set(uncertain);
      if (uncertain) {
        this.actionErrors.set(['billing.confirmUncertain']);
        return;
      }
      if (fields['quote_id'] || error.statusCode === 404 || code?.includes('offer_unavailable')) {
        this.clearReview();
      }
    }
    if (code?.includes('offer_unavailable') || (error.statusCode === 404 && !!this.offer())) {
      this.selectedPlan.set(null);
      this.loadPlans();
    }
    this.actionErrors.set(messages.length ? messages : ['billing.error']);
  }
  private clearReview(): void {
    clearTimeout(this.reviewTimer);
    this.review.set(null);
    this.expired.set(false);
  }
}
