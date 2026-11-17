import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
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
  plans() {
    return this.api.get<BillingPlan[]>('subscription/plans');
  }
  readiness() {
    return this.api.get<SetupReadiness>('onboarding');
  }
  invoices(page = 1) {
    return this.api.get<BillingPage<BillingInvoice>>(this.base + '/invoices', {
      params: { page },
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
  cancelChange() {
    return this.api.delete(this.base + '/changes/scheduled');
  }
  cancel(cancel: boolean) {
    return this.api.put(this.base + '/cancellation', { cancel_at_period_end: cancel });
  }
}
