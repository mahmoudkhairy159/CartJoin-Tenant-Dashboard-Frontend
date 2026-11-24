import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { of, throwError } from 'rxjs';
import { BillingApiService } from './billing-api.service';
import { BillingComponent } from './billing.component';
import { BillingPlan, BillingQuote } from './billing.models';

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
