import { Paginated } from '@core/models/paginated.model';

export interface BillingFeature {
  key: string;
  audience: 'tenant' | 'vendor' | 'customer';
  label: string;
  description: string;
}

export interface BillingPlan {
  id: number;
  slug: string;
  version: number;
  name: string;
  description: string | null;
  price: string;
  currency_code: string;
  billing_cycle: number;
  trial_days: number;
  grace_days: number;
  max_products: number | null;
  max_vendors: number | null;
  max_staff: number | null;
  max_branches?: number | null;
  max_orders?: number | null;
  marketplace_enabled: boolean;
  is_test: boolean;
  is_active: boolean;
  is_published: boolean;
  package_key?: 'store' | 'marketplace' | null;
  feature_keys?: string[];
  feature_details?: BillingFeature[];
  translations: Record<string, { name: string; description?: string }>;
}
export interface BillingSubscription {
  id: number;
  tenant_id: number;
  plan: BillingPlan;
  status: number;
  status_label: string;
  pending_plan_id: number | null;
  pending_plan: BillingPlan | null;
  period_starts_at: string;
  period_ends_at: string;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
  cancel_at_period_end: boolean;
  exception_code: string | null;
  exception_invoice_id: number | null;
}
export interface BillingOverview {
  subscription: BillingSubscription | null;
  usage: Record<string, number>;
  legacy_access: boolean;
  new_sales_allowed: boolean;
  mode: number;
  downgrade_blockers: Record<string, number>;
  test_payments_available: boolean;
  service_access?: {
    state: 'legacy' | 'trialing' | 'activation_required' | 'trial_expired' | 'active' | 'grace' | 'sales_restricted' | 'renewal_funded' | 'cancelled' | 'tenant_inactive';
    access_ends_at: string | null;
    grace_ends_at: string | null;
    new_sales_allowed: boolean;
  };
}
export interface BillingQuote {
  quote_id: string;
  live_payment_available?: boolean;
  expires_at: string;
  kind: 'activation' | 'upgrade' | 'scheduled';
  plan_id: number;
  base_plan_id?: number;
  period_starts_on_settlement?: boolean;
  period_start: string;
  period_end: string;
  subtotal: string;
  tax_total: string;
  total: string;
  currency_code: string;
  gained_feature_keys?: string[];
  removed_feature_keys?: string[];
}
export interface BillingInvoice {
  id: number;
  number: string;
  status: number;
  status_label: string;
  total: string;
  currency_code: string;
  is_test: boolean;
  live_payment_available?: boolean;
  paid_at: string | null;
  period_starts_at: string;
  period_ends_at: string;
  failure_code: string | null;
}
export interface SetupReadiness {
  tenant_id: number;
  steps: Record<string, boolean>;
  ready: boolean;
  provider_mode: string;
  launch_required?: boolean;
  launched_at?: string | null;
  can_launch?: boolean;
}
export type BillingPage<T> = Paginated<T>;

export function billingPlanName(plan: BillingPlan, language: string): string {
  return plan.translations[language]?.name ?? plan.name;
}

export function billingPlanOptions(page: BillingPage<BillingPlan> | undefined, label: (plan: BillingPlan) => string) {
  if (!page) return undefined;
  return { ...page, items: page.items.map((plan) => ({ id: plan.id, name: label(plan), plan })) };
}
