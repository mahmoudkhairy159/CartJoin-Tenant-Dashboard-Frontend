import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  ProviderRateQuote,
  ProviderRateQuotePayload,
  ShipmentLabel,
  ShipmentLabelProvider,
  ShipmentLabelPayload,
  ShippingProviderCredentialsPayload,
  ShippingProviderEnablePayload,
  TenantShippingProvider,
  validateShipmentLabelFile,
} from '@domain/models/shipping-provider.model';
import {
  ProviderRateQuotePageQuery,
  TenantShippingProviderPageQuery,
} from '../models/shipping-provider-filters.model';
import {
  providerRateQuoteListParams,
  tenantShippingProviderListParams,
} from './shipping-provider-query.util';

export interface ShippingProviderWriteOptions {
  context?: HttpContext;
}

/**
 * Provider bindings, rate quotes and shipment labels, from
 * `Modules/ShippingProvider/routes/tenant-api.php`.
 *
 * **Every provider route is keyed by the platform provider's id**, not the
 * binding's — `{providerId}` in the route file, and the services look the
 * binding up by `(tenant_id, provider_id)`. Passing `binding.id` would 404, so
 * every method here takes `providerId` by name to make that hard to get wrong.
 */
@Injectable({ providedIn: 'root' })
export class ShippingProvidersApiService {
  private readonly api = inject(ApiClient);

  private readonly providersPath = 'shipping-providers';
  private readonly quotesPath = 'shipping-rate-quotes';

  // ------------------------------------------------------------------
  // Provider bindings
  // ------------------------------------------------------------------

  /**
   * ⚠️ Lists **only providers this store has already enabled** — the query is
   * over the binding table, scoped to the acting tenant.
   */
  listProviders(
    query: TenantShippingProviderPageQuery = {},
  ): Observable<Paginated<TenantShippingProvider> | undefined> {
    return this.api.get<Paginated<TenantShippingProvider>>(this.providersPath, {
      params: toQueryParams(tenantShippingProviderListParams(query)),
    });
  }

  availableProviderOptions(query: {
    search?: string;
    per_page: number;
  }): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>(`${this.providersPath}/available`, {
      params: toQueryParams(query),
    });
  }

  /** Enabled carriers use the platform provider ID as the option value. */
  providerOptions(
    query: { search?: string } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listProviders({ search: query.search }).pipe(map(toProviderOptions));
  }

  /**
   * Creates the binding. Answers **201 with the binding**, unlike the three
   * lifecycle routes below, which answer a bare message.
   *
   * Enabling one that is already enabled is a 422, not a no-op.
   */
  enableProvider(
    providerId: number,
    payload: ShippingProviderEnablePayload = {},
    options: ShippingProviderWriteOptions = {},
  ): Observable<TenantShippingProvider | undefined> {
    return this.api.post<TenantShippingProvider>(
      `${this.providersPath}/${providerId}/enable`,
      payload,
      options,
    );
  }

  /**
   * Replaces the stored credentials wholesale.
   *
   * They are write-only — `TenantShippingProviderResource` never serialises
   * them — so there is nothing to merge against and a partial map would silently
   * drop the keys it omits. The form submits the complete set or nothing.
   */
  updateCredentials(
    providerId: number,
    payload: ShippingProviderCredentialsPayload,
    options: ShippingProviderWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.put<void>(`${this.providersPath}/${providerId}/credentials`, payload, options);
  }

  updateVendorLabelPolicy(providerId: number, enabled: boolean): Observable<void | undefined> {
    return this.api.put<void>(`${this.providersPath}/${providerId}/vendor-label-policy`, {
      enabled,
    });
  }

  /** Gated by `shipping-providers.enable`, not by a key of its own. */
  activateProvider(providerId: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.providersPath}/${providerId}/activate`, undefined);
  }

  /** Gated by `shipping-providers.enable`, not by a key of its own. */
  deactivateProvider(providerId: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.providersPath}/${providerId}/deactivate`, undefined);
  }

  /** Detaches the binding — the platform provider itself is untouched. */
  detachProvider(providerId: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.providersPath}/${providerId}`);
  }

  // ------------------------------------------------------------------
  // Rate quotes
  // ------------------------------------------------------------------

  listRateQuotes(
    query: ProviderRateQuotePageQuery = {},
  ): Observable<Paginated<ProviderRateQuote> | undefined> {
    return this.api.get<Paginated<ProviderRateQuote>>(this.quotesPath, {
      params: toQueryParams(providerRateQuoteListParams(query)),
    });
  }

  showRateQuote(id: number): Observable<ProviderRateQuote | undefined> {
    return this.api.get<ProviderRateQuote>(`${this.quotesPath}/${id}`);
  }

  createRateQuote(
    payload: ProviderRateQuotePayload,
    options: ShippingProviderWriteOptions = {},
  ): Observable<ProviderRateQuote | undefined> {
    return this.api.post<ProviderRateQuote>(this.quotesPath, payload, options);
  }

  destroyRateQuote(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.quotesPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Shipment labels — nested under a shipment, never listed globally
  // ------------------------------------------------------------------

  labelProviders(shipmentId: number): Observable<ShipmentLabelProvider[] | undefined> {
    return this.api.get<ShipmentLabelProvider[]>(`shipments/${shipmentId}/labels/providers`);
  }

  /** Returns a plain collection: this route does not paginate. */
  listLabels(shipmentId: number): Observable<ShipmentLabel[] | undefined> {
    return this.api.get<ShipmentLabel[]>(`shipments/${shipmentId}/labels`);
  }

  /**
   * A real multipart upload — not the presigned-S3 flow the catalogue images
   * use. The file rules (`mimes:pdf,zpl,png,jpg,jpeg`, `max:10240`) are checked
   * here first so an oversized file is refused before it is sent, surfaced as
   * the same 422 shape the backend would have returned.
   */
  createLabel(
    shipmentId: number,
    payload: ShipmentLabelPayload,
    options: ShippingProviderWriteOptions = {},
  ): Observable<ShipmentLabel | undefined> {
    const message = payload.label ? validateShipmentLabelFile(payload.label) : null;
    if (message) {
      return throwError(() => labelFileError(message));
    }

    const body = new FormData();
    if (payload.label) body.append('label', payload.label);
    body.append('provider_id', String(payload.provider_id));
    if (payload.tracking_number) {
      body.append('tracking_number', payload.tracking_number);
    }

    return this.api.post<ShipmentLabel>(`shipments/${shipmentId}/labels`, body, options);
  }

  destroyLabel(shipmentId: number, id: number): Observable<void | undefined> {
    return this.api.delete<void>(`shipments/${shipmentId}/labels/${id}`);
  }
}

/** A binding's label is its provider's name; the id is the provider's. */
function toProviderOptions(
  page: Paginated<TenantShippingProvider> | undefined,
): Paginated<DropdownOption> | undefined {
  return page
    ? {
        ...page,
        items: page.items.map((binding) => ({
          id: binding.provider_id,
          name: binding.provider?.name ?? `#${binding.provider_id}`,
        })),
      }
    : undefined;
}

function labelFileError(message: string): ApiError {
  return { statusCode: 422, message, errors: { label: [message] } };
}
