import { I18nService } from '@core/i18n/i18n.service';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendor } from '@domain/models/tenant-vendor.model';
import { entityCommands } from '@shared/utils/entity-destinations';
import {
  tenantVendorColumns,
  vendorAddressColumns,
  vendorPayoutAccountColumns,
} from './tenant-vendor-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;

const row: TenantVendor = {
  id: 42,
  tenant_id: 1,
  vendor_id: 900,
  status: TenantVendorStatus.APPROVED,
  commission_percentage: '12.50',
  approved_by_id: null,
  approved_by_type: null,
  approved_at: null,
  first_approved_by_id: null,
  first_approved_by_type: null,
  first_approved_at: null,
  notes: null,
  created_at: null,
  updated_at: null,
  vendor: {
    id: 900,
    name: 'Acme',
    slug: 'acme',
    logo_url: null,
    email: 'acme@example.com',
    phone: null,
    website: null,
  },
};

describe('tenantVendorColumns', () => {
  /**
   * `/tenant-vendors/:id` takes the association id (`row.id`), never
   * `row.vendor_id`, which addresses the platform-side vendor.
   */
  it('links the vendor name on the association id', () => {
    const columns = tenantVendorColumns(i18n, 'en');
    const reference = columns.find((column) => column.key === 'vendor')?.reference?.(row);

    expect(reference).toEqual({ type: 'tenant-vendor', id: 42 });
    expect(entityCommands('tenant-vendor', reference?.id)).toEqual(['/tenant-vendors', 42]);
  });

  /** The id column keeps its data but no longer carries the link. */
  it('leaves the id column unlinked', () => {
    const columns = tenantVendorColumns(i18n, 'en');
    const idColumn = columns.find((column) => column.key === 'id');

    expect(idColumn).toBeDefined();
    expect(idColumn?.reference).toBeUndefined();
  });
});

/**
 * Both resources emit `vendor_id` (a `vendors.id`) and no `tenant_vendor_id`,
 * so nothing on these rows addresses `/tenant-vendors/:id`. Until the backend
 * carries the association id, the vendor stays readable text rather than a
 * link to the wrong record.
 */
describe('vendor sub-resource columns', () => {
  it('leaves the vendor cell unlinked on addresses and payout accounts', () => {
    const addressVendor = vendorAddressColumns(i18n).find((column) => column.key === 'vendor');
    const payoutVendor = vendorPayoutAccountColumns(i18n, 'en').find(
      (column) => column.key === 'vendor',
    );

    expect(addressVendor?.reference).toBeUndefined();
    expect(payoutVendor?.reference).toBeUndefined();
  });
});
