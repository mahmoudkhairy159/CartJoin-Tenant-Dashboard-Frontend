import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `TenantShippingProviderController::index` whitelists
 * `search, isActive, dateRange`, and `TenantShippingProviderFilter` implements
 * **Nothing is sortable** on either list here. Both controllers call their
 * service's `listForTenant`/`listTenantProviders` directly and never read
 * `sortBy` or `sortDirection` — neither goes through `handleIndex`.
 *
 * all three. `search` matches the **platform provider's** code and name, not
 * anything on the binding.
 */
export interface TenantShippingProviderFilters {
  isActive: 0 | 1;
}

export const TENANT_SHIPPING_PROVIDER_FILTER_SPEC: FilterSpec<TenantShippingProviderFilters> = {
  isActive: zeroOrOneQueryValue,
};

export type TenantShippingProviderPageQuery = ListQuery<TenantShippingProviderFilters>;

/**
 * ⚠️ **Two of the rate-quote filter's four useful methods are unreachable, and
 * one it is handed does not exist.**
 *
 * `ProviderRateQuoteController::index` whitelists
 * `search, providerId, isActive, dateRange`, but `ProviderRateQuoteFilter`
 * implements `search, providerId, shipmentId, currencyId, amountRange,
 * dateRange` — no `isActive`. So:
 *
 * - `isActive` is forwarded and **silently dropped**; offering the control
 *   would show a filter that does nothing. It is not modelled.
 * - `shipmentId` and `currencyId` are implemented but **never forwarded**,
 *   which is why a shipment's detail page has no quotes tab: the list cannot be
 *   scoped to one shipment. Recorded in `backend-patches/`.
 *
 * That leaves `providerId`, keyed by the **platform provider's** id.
 */
export interface ProviderRateQuoteFilters {
  providerId: number;
}

export const PROVIDER_RATE_QUOTE_FILTER_SPEC: FilterSpec<ProviderRateQuoteFilters> = {
  providerId: positiveIntegerQueryValue,
};

export type ProviderRateQuotePageQuery = ListQuery<ProviderRateQuoteFilters>;
