import { map, of } from 'rxjs';

import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';

export function verifiedPayoutAccountsPicker(
  api: TenantVendorsApiService,
  currentVendor: () => number | undefined,
): EntitySelectSource {
  return (query) => {
    const vendorId = currentVendor();
    if (!vendorId) return of(undefined);

    return api.listPayoutAccounts({ ...query, vendorId, isVerified: 1 }).pipe(
      map(
        (page) =>
          page && {
            ...page,
            items: page.items.map((account) => ({
              id: account.id,
              name:
                [account.provider, account.external_account_reference_masked]
                  .filter(Boolean)
                  .join(' · ') || '#' + account.id,
            })),
          },
      ),
    );
  };
}
