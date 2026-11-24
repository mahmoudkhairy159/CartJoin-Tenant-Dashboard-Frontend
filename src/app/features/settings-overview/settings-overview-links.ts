import type { PermissionKey } from '@core/authorization/permission-keys';
import { STORE_SETTINGS_PERMISSIONS } from '@features/store-settings/store-settings.permissions';
import { STOREFRONT_PERMISSIONS } from '@features/storefront/storefront.permissions';
import { FEATURE_POLICY_PERMISSIONS } from '@features/feature-policies/feature-policy.permissions';
import { SEO_SETTINGS_ROUTE_PERMISSIONS } from '@features/seo/seo.permissions';
import { CMS_PAGE_PERMISSIONS } from '@features/cms/cms.permissions';
import { PAYMENT_GATEWAY_PERMISSIONS } from '@features/payments/payments.permissions';
import { SHIPPING_ZONE_PERMISSIONS } from '@features/shipping/shipping.permissions';
import { MY_STORE_PERMISSIONS } from '@features/my-store/my-store.permissions';
import { REFERENCE_DATA_ROUTE_PERMISSIONS } from '@features/reference-data/reference-data.permissions';

export const SETTINGS_OVERVIEW_LINKS = [
  { path: '/settings', label: 'nav.storeSettings', permission: STORE_SETTINGS_PERMISSIONS.show },
  { path: '/my-store', label: 'nav.myStore', permission: MY_STORE_PERMISSIONS.show },
  { path: '/storefront/settings', label: 'nav.storefrontSettings', permission: STOREFRONT_PERMISSIONS.settings },
  { path: '/storefront/design', label: 'storefront.design.title', permission: STOREFRONT_PERMISSIONS.settings },
  { path: '/storefront/home', label: 'nav.storefrontHome', permission: STOREFRONT_PERMISSIONS.home },
  { path: '/cms/pages', label: 'nav.cmsPages', permission: CMS_PAGE_PERMISSIONS.show },
  { path: '/seo/settings', label: 'nav.seoSettings', permission: SEO_SETTINGS_ROUTE_PERMISSIONS },
  { path: '/payment-gateways', label: 'nav.paymentGateways', permission: PAYMENT_GATEWAY_PERMISSIONS.show },
  { path: '/shipping-zones', label: 'nav.shippingZones', permission: SHIPPING_ZONE_PERMISSIONS.show },
  { path: '/feature-policies', label: 'featurePolicies.title', permission: FEATURE_POLICY_PERMISSIONS.manage },
  { path: '/reference-data', label: 'nav.referenceData', permission: REFERENCE_DATA_ROUTE_PERMISSIONS },
] as const;

export const SETTINGS_OVERVIEW_PERMISSIONS = SETTINGS_OVERVIEW_LINKS.flatMap<PermissionKey>(({ permission }) =>
  typeof permission === 'string' ? [permission] : [...permission],
);
