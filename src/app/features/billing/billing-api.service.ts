import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import {
  BillingOverview,
  BillingPlan,
  BillingQuote,
  BillingInvoice,
  BillingPage,
  SetupReadiness,
} from './billing.models';
@Injectable({ providedIn: 'root' })
export class BillingApiService {
  private readonly api = inject(ApiClient);
  private readonly base = 'subscription';
  overview() {
    return this.api.get<BillingOverview>(this.base);
  }
  plans(query: { page?: number; per_page?: number; search?: string } = {}) {
    return this.api.get<BillingPage<BillingPlan>>('subscription/plans', {
      params: { ...query, ...offsetPageParams(query.page, query.per_page) },
    });
  }
  readiness() {
    return this.api.get<SetupReadiness>('onboarding');
  }
  launch() {
    return this.api.post<SetupReadiness>('onboarding/launch');
  }
  invoices(page = 1, perPage?: number) {
    return this.api.get<BillingPage<BillingInvoice>>(this.base + '/invoices', {
      params: offsetPageParams(page, perPage),
    });
  }
  enroll(planId: number) {
    return this.api.post(this.base + '/enroll', { plan_id: planId });
  }
  quote(planId: number) {
    return this.api.post<BillingQuote>(this.base + '/quotes', { plan_id: planId });
  }
  confirm(quoteId: string, key: string) {
    return this.api.post<{ invoice_id: number | null }>(this.base + '/changes', {
      quote_id: quoteId,
      idempotency_key: key,
    });
  }
  testPayment(invoiceId: number, succeeded: boolean, eventId: string) {
    return this.api.post(this.base + `/invoices/${invoiceId}/test-payment`, {
      succeeded,
      event_id: eventId,
    });
  }
  paymentSession(invoiceId: number) {
    return this.api.post<{ session_id: string; redirect_url: string }>(
      this.base + `/invoices/${invoiceId}/payment-session`,
    );
  }
  cancelChange() {
    return this.api.delete(this.base + '/changes/scheduled');
  }
  cancel(cancel: boolean) {
    return this.api.put(this.base + '/cancellation', { cancel_at_period_end: cancel });
  }
}
