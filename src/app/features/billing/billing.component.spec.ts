import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { of, throwError } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { BillingApiService } from './billing-api.service';
import { BillingCurrentPlanComponent } from './billing-current-plan.component';
import { BillingComponent } from './billing.component';
import { BillingOverview, BillingPlan, BillingQuote } from './billing.models';

const offer: BillingPlan = {
  id: 14,
  slug: 'store-monthly',
  version: 2,
  name: 'Store',
  description: null,
  price: '499.00',
  currency_code: 'EGP',
  billing_cycle: BillingCycle.MONTHLY,
  trial_days: 14,
  grace_days: 7,
  max_products: 500,
  max_vendors: 0,
  max_staff: 3,
  marketplace_enabled: false,
  is_test: false,
  is_active: true,
  is_published: true,
  translations: {},
};

function setup() {
  const language = signal<'en' | 'ar'>('en');
  const api = {
    overview: vi.fn(() => of(null)),
    plans: vi.fn(() => of({ items: [offer] })),
    invoices: vi.fn(() =>
      of({ items: [{ id: 9 }], pagination: { current_page: 1, last_page: 1 } }),
    ),
    automaticRenewal: vi.fn(() => of({ available: false, enabled: false })),
    capacityPacks: vi.fn(() => of({ offers: [], current: [], pending: null, effective_at: null })),
    readiness: vi.fn(() => of(null)),
    quote: vi.fn(() => {
      const quote: BillingQuote = {
        quote_id: 'reviewed-quote',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        kind: 'upgrade',
        plan_id: offer.id,
        period_start: '2026-11-19T00:00:00Z',
        period_end: '2026-12-19T00:00:00Z',
        subtotal: '100.00',
        tax_total: '0.00',
        total: '100.00',
        currency_code: 'EGP',
      };
      return of(quote);
    }),
    confirm: vi.fn<(id: string, key: string) => ReturnType<BillingApiService['confirm']>>(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: BillingApiService, useValue: api },
      { provide: I18nService, useValue: { language } },
    ],
  });
  return {
    api,
    language,
    create: () => TestBed.runInInjectionContext(() => new BillingComponent()),
  };
}

describe('BillingCurrentPlanComponent', () => {
  function render(canManage: boolean) {
    const language = signal<'en' | 'ar'>('en');
    TestBed.configureTestingModule({
      imports: [BillingCurrentPlanComponent],
      providers: [
        provideTranslateStub(),
        { provide: SessionStore, useValue: { tenantAdmin: () => null } },
        { provide: PermissionService, useValue: { hasAny: () => canManage } },
        { provide: I18nService, useValue: { language } },
      ],
    });
    const data: BillingOverview = {
      subscription: {
        id: 1, tenant_id: 3, status: 1, status_label: 'Trial', cancel_at_period_end: false,
        plan: { ...offer, translations: { ar: { name: 'المتجر' } } },
        pending_plan: offer, pending_plan_id: offer.id,
        period_starts_at: '2026-01-01', period_ends_at: '2026-02-01', trial_ends_at: '2026-01-14',
        grace_ends_at: null, exception_code: null, exception_invoice_id: null,
      },
      usage: {}, legacy_access: false, new_sales_allowed: true, mode: 1, downgrade_blockers: {},
      test_payments_available: false,
      service_access: {
        state: 'trialing', access_ends_at: null, grace_ends_at: null, new_sales_allowed: true,
      },
    };
    const fixture = TestBed.createComponent(BillingCurrentPlanComponent);
    fixture.componentRef.setInput('overview', data);
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    return { fixture, language, host: fixture.nativeElement as HTMLElement };
  }

  it('updates the trial plan label with the language and locks both cancellation actions during writes', () => {
    const { fixture, language, host } = render(true);
    expect(host.querySelector('.billing-plan__name')?.textContent).toContain('Store');
    expect(host.querySelector('.billing-plan__deadline')?.textContent).toContain('billing.trialEnds');
    language.set('ar');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(host.querySelector('.billing-plan__name')?.textContent).toContain('المتجر');
    const schedule = host.querySelector<HTMLButtonElement>('.billing-plan__cancel')!;
    const pending = host.querySelector<HTMLButtonElement>('.billing-plan__alerts button')!;
    expect(schedule.disabled).toBe(true);
    expect(pending.disabled).toBe(true);
    const toggle = vi.fn();
    const cancel = vi.fn();
    fixture.componentInstance.toggleCancellation.subscribe(toggle);
    fixture.componentInstance.cancelChange.subscribe(cancel);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    schedule.click();
    pending.click();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('keeps billing changes hidden from viewers without management permission', () => {
    const { host } = render(false);
    expect(host.querySelector('.billing-plan__cancel')).toBeNull();
    expect(host.querySelector('.billing-plan__alerts app-action-button')).toBeNull();
  });
});

describe('BillingComponent', () => {
  it('loads invoice history independently when the plan catalog fails', () => {
    const { api, create } = setup();
    api.plans.mockReturnValue(throwError(() => new Error('Catalog unavailable')));

    const billing = create();

    expect(billing.sections().plans).toBe('error');
    expect(billing.sections().invoices).toBe('ready');
    expect(billing.invoices().map(({ id }) => id)).toEqual([9]);
  });

  it('retries the same confirmation after a timeout, quote expiry, and rate limit', () => {
    const { api, create } = setup();
    api.confirm
      .mockReturnValueOnce(throwError(() => ({ statusCode: 408 })))
      .mockReturnValueOnce(throwError(() => ({ statusCode: 429 })))
      .mockReturnValueOnce(of({ invoice_id: 9 }));
    const billing = create();

    billing.selectPlan(offer.id);
    billing.getQuote();
    billing.confirmQuote();

    expect(billing.confirmRetry()).toBe(true);
    billing.expired.set(true);
    billing.getQuote();
    billing.confirmQuote();
    expect(billing.confirmRetry()).toBe(true);
    billing.confirmQuote();

    expect(api.quote).toHaveBeenCalledTimes(1);
    expect(api.confirm.mock.calls[0]?.[0]).toBe('reviewed-quote');
    expect(api.confirm.mock.calls[0]?.[1]).toBeTruthy();
    expect(api.confirm.mock.calls[1]).toEqual(api.confirm.mock.calls[0]);
    expect(api.confirm.mock.calls[2]).toEqual(api.confirm.mock.calls[0]);
    expect(billing.saved()).toBe(true);
    expect(billing.confirmRetry()).toBe(false);
  });

  it('reloads server-localized labels without replacing the reviewed quote', () => {
    const { api, language, create } = setup();
    const feature = {
      key: 'tenant.catalog.import',
      audience: 'tenant' as const,
      label: 'Catalog import',
      description: '',
    };
    const englishOffer = { ...offer, feature_details: [feature] };
    const arabicOffer = { ...offer, feature_details: [{ ...feature, label: 'استيراد الكتالوج' }] };
    api.plans.mockReturnValueOnce(of({ items: [englishOffer] })).mockReturnValueOnce(of({ items: [arabicOffer] }));
    const billing = create();
    billing.selectPlan(offer.id);
    billing.getQuote();
    const reviewed = billing.review();

    language.set('ar');
    TestBed.tick();

    expect(billing.review()).toBe(reviewed);
    expect(billing.featureLabel(feature.key, reviewed?.offer)).toBe('استيراد الكتالوج');
    expect(api.invoices).toHaveBeenCalledTimes(2);
  });
});
