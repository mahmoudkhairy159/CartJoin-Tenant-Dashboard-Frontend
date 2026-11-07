/**
 * Shipping providers — `Modules/ShippingProvider`.
 *
 * A *provider* (DHL, Aramex, …) is a **platform-level** record. What a store
 * owns is a *binding*: the row that says this store has enabled that provider,
 * with its own credentials and active flag. Every route on this guard operates
 * on the binding, addressed by the **platform provider's id**, not the
 * binding's.
 *
 * ⚠️ **The catalogue of providers is not readable from this guard.**
 * `GET /shipping-providers` lists only bindings that already exist, and
 * `listTenantProviders` merges the acting tenant into the filters before
 * querying the binding table. There is no tenant-side route that answers "which
 * providers could I enable?", so `POST /shipping-providers/{providerId}/enable`
 * needs an id the operator cannot discover here. The screen says so plainly
 * rather than presenting an empty picker. Recorded in
 * `tenant-dashboard-frontend-documentation/backend-patches/`.
 */

export interface ShippingProviderSummary {
  id: number;
  code: string;
  name: string;
  /** `0 | 1` tinyints, as the resource casts them. */
  supports_labels: 0 | 1;
  supports_tracking: 0 | 1;
}

/**
 * One store's binding to a provider.
 *
 * `has_credentials` is the only thing said about the stored secrets:
 * `TenantShippingProviderResource` never serialises `credentials`, by design.
 * So an empty credentials editor means "leave what is stored alone" — the same
 * write-only rule the payment gateways follow.
 */
export interface TenantShippingProvider {
  id: number;
  tenant_id: number;
  provider_id: number;
  is_active: 0 | 1;
  has_credentials: boolean;
  provider?: ShippingProviderSummary;
  created_at: string | null;
  updated_at: string | null;
}

/** `PUT /shipping-providers/{providerId}/credentials` — free-form string map. */
export interface ShippingProviderCredentialsPayload {
  credentials: Record<string, string>;
}

/**
 * `POST /shipping-providers/{providerId}/enable`.
 *
 * `is_active` is the only accepted field and it is optional. Enabling a
 * provider that is already enabled is a **422**, not an idempotent no-op.
 */
export interface ShippingProviderEnablePayload {
  is_active?: boolean;
}

// ---------------------------------------------------------------------------
// Rate quotes
// ---------------------------------------------------------------------------

/**
 * A price a provider quoted for a shipment.
 *
 * These are **recorded, not fetched**: there is no "ask the carrier" route on
 * this guard, so `POST /shipping-rate-quotes` is the operator writing down a
 * quote they obtained elsewhere. `is_expired` is computed server-side from
 * `expires_at`; a quote with no expiry never expires.
 */
export interface ProviderRateQuote {
  id: number;
  tenant_id: number;
  provider_id: number;
  shipment_id: number | null;
  shipment_tracking_number?: string | null;
  /** Decimal — a string end-to-end. */
  amount: string;
  currency_id: number;
  /** Present only when the currency was eager-loaded. */
  currency_code?: string | null;
  expires_at: string | null;
  metadata: Record<string, unknown> | null;
  is_expired: boolean;
  provider?: Pick<ShippingProviderSummary, 'id' | 'code' | 'name'>;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `expires_at` is validated `after:now`, so a quote cannot be recorded already
 * expired. `metadata` is a free-form array with no declared shape, and this
 * dashboard does not invent one for it.
 *
 * There is no update route — a quote is created and deleted, never edited.
 */
export interface ProviderRateQuotePayload {
  provider_id: number;
  currency_id: number;
  shipment_id?: number | null;
  amount: string;
  expires_at?: string | null;
}

// ---------------------------------------------------------------------------
// Shipment labels
// ---------------------------------------------------------------------------

/**
 * A printable label attached to a shipment.
 *
 * `label_url` is a plain URL the backend already resolved, so unlike the
 * invoice PDF it is linkable rather than something that must be fetched with
 * the bearer token.
 */
export interface ShipmentLabel {
  id: number;
  tenant_id: number;
  shipment_id: number;
  provider_id: number;
  label_url: string | null;
  tracking_number: string | null;
  provider?: Pick<ShippingProviderSummary, 'id' | 'code' | 'name'>;
  created_at: string | null;
  updated_at: string | null;
}

/** The extensions the backend's `mimes:` rule accepts, for the file input. */
export const SHIPMENT_LABEL_EXTENSIONS = ['pdf', 'zpl', 'png', 'jpg', 'jpeg'] as const;

/** `max:10240` in the request rules — kilobytes, so 10 MB. */
export const SHIPMENT_LABEL_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Multipart, because the label is a real file upload — not the presigned-S3
 * flow the catalogue images use. There is no update route.
 */
export interface ShipmentLabelPayload {
  label: File;
  provider_id: number;
  tracking_number?: string | null;
}

/** Rejects a label file before an upload is attempted; returns an i18n key. */
export function validateShipmentLabelFile(file: File): string | null {
  if (file.size > SHIPMENT_LABEL_MAX_BYTES) {
    return 'shipmentLabels.errors.tooLarge';
  }

  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return (SHIPMENT_LABEL_EXTENSIONS as readonly string[]).includes(extension)
    ? null
    : 'shipmentLabels.errors.unsupportedType';
}
