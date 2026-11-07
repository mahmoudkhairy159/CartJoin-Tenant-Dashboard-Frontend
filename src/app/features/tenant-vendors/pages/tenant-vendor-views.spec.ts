import { I18nService } from '@core/i18n/i18n.service';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { TenantVendor, VendorAddress, VendorPayoutAccount } from '@domain/models/tenant-vendor.model';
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

describe('vendor sub-resource columns', () => {
  it('links addresses and payout accounts only when the vendor association ID is supplied', () => {
    const addressVendor = vendorAddressColumns(i18n).find((column) => column.key === 'vendor');
    const payoutVendor = vendorPayoutAccountColumns(i18n, 'en').find(
      (column) => column.key === 'vendor',
    );

    const vendor = { id: 900, name: 'Acme', slug: 'acme', tenant_vendor_id: 42 };
    const address = { vendor_id: 900, vendor } as VendorAddress;
    const account = { vendor_id: 900, vendor } as VendorPayoutAccount;
    expect(addressVendor?.reference?.(address)).toEqual({ type: 'tenant-vendor', id: 42 });
    expect(payoutVendor?.reference?.(account)).toEqual({ type: 'tenant-vendor', id: 42 });

    const vendorWithoutAssociation = { id: 900, name: 'Acme', slug: 'acme' };
    const addressReference = addressVendor?.reference?.({ ...address, vendor: vendorWithoutAssociation });
    const payoutReference = payoutVendor?.reference?.({ ...account, vendor: vendorWithoutAssociation });
    expect(entityCommands('tenant-vendor', addressReference?.id)).toBeNull();
    expect(entityCommands('tenant-vendor', payoutReference?.id)).toBeNull();
  });
});
