import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { TenantAdminsApiService } from './services/tenant-admins-api.service';

export interface TenantAdminActionTarget {
  id: number;
  name: string;
}

export interface TenantAdminActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/**
 * Shared lifecycle and delete confirmations for the list and detail surfaces.
 *
 * There is no restore action: `{id}/restore-account` exists on the
 * platform-admin guard but not this one, so a staff account the holder closed
 * themselves can only be reinstated by the platform.
 */
export function createTenantAdminActions(adminsApi: TenantAdminsApiService) {
  const confirm = createConfirmAction();

  return {
    confirmActivate(admin: TenantAdminActionTarget, outcome: TenantAdminActionOutcome): void {
      confirm.run(
        {
          title: 'tenantAdmins.lifecycle.activateTitle',
          body: 'tenantAdmins.lifecycle.activatePrompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'tenantAdmins.actions.activate',
        },
        () => adminsApi.deactivate(admin.id),
        { success: 'tenantAdmins.lifecycle.activateSuccess', ...outcome },
      );
    },
    confirmDeactivate(admin: TenantAdminActionTarget, outcome: TenantAdminActionOutcome): void {
      confirm.run(
        {
          title: 'tenantAdmins.lifecycle.deactivateTitle',
          body: 'tenantAdmins.lifecycle.deactivatePrompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'tenantAdmins.actions.deactivate',
          destructive: true,
        },
        () => adminsApi.deactivate(admin.id),
        { success: 'tenantAdmins.lifecycle.deactivateSuccess', ...outcome },
      );
    },
    confirmDelete(admin: TenantAdminActionTarget, outcome: TenantAdminActionOutcome): void {
      confirm.run(
        {
          title: 'tenantAdmins.delete.title',
          body: 'tenantAdmins.delete.prompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'tenantAdmins.actions.delete',
          destructive: true,
        },
        () => adminsApi.destroy(admin.id),
        { success: 'tenantAdmins.delete.success', ...outcome },
      );
    },
  };
}
