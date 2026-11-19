import { computed, inject } from '@angular/core';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';

export function injectCodReconciliationScope() {
  const session = inject(SessionStore);
  const permissions = inject(PermissionService);
  return computed(() => {
    const actor = session.tenantAdmin();
    const credential = session.credential();
    if (
      !actor ||
      !credential ||
      !permissions.has(actor.role, SHIPPING_PROVIDER_PERMISSIONS.reconcileCod)
    ) {
      return null;
    }
    return `${actor.tenant_id}:${actor.id}:${credential.sessionId ?? ''}`;
  });
}
