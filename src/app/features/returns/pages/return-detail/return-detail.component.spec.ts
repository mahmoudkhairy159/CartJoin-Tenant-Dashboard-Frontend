import { NonNullableFormBuilder, FormBuilder } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ReturnStatus } from '@domain/enums/return-status';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { OrderReturn } from '@domain/models/order-return.model';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { EMPTY, of } from 'rxjs';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { BostaReturnPickup, ReturnsApiService } from '../../services/returns-api.service';
import { ReturnDetailComponent } from './return-detail.component';

describe('Return pickup recovery', () => {
  it('requires both permissions and resumes the inspection only after verified recovery', async () => {
    const pending: BostaReturnPickup = {
      available: false,
      operational: true,
      status: 'review',
      revision: 3,
      can_recover: true,
      has_unresolved_pickup: true,
    };
    const closed: BostaReturnPickup = {
      ...pending,
      status: 'closed',
      revision: 4,
      can_recover: false,
      has_unresolved_pickup: false,
      manual_allowed: true,
    };
    const api = { recoverBostaPickup: vi.fn(() => of(closed)) };
    await TestBed.configureTestingModule({
      imports: [ReturnDetailComponent],
      providers: [
        provideTranslateStub(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: EMPTY } },
        { provide: ReturnsApiService, useValue: api },
        { provide: NonNullableFormBuilder, useFactory: () => new FormBuilder().nonNullable },
      ],
    })
      .overrideComponent(ReturnDetailComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const session = TestBed.inject(SessionStore);
    const setPermissions = (...permissions: PermissionKey[]) =>
      session.setTenantAdmin({
        tenant_id: 7,
        role: { permission_type: TenantRolePermissionType.CUSTOM, permissions },
      } as TenantAdmin);
    setPermissions(RETURN_PERMISSIONS.update, RETURN_PERMISSIONS.markReceived);
    const component = TestBed.createComponent(ReturnDetailComponent).componentInstance;
    component.returnId.set(7);
    component.orderReturn.set({
      id: 7,
      tenant_id: 7,
      status: ReturnStatus.APPROVED,
    } as OrderReturn);
    component.pickup.set(pending);
    component.pickupTracking.set('00042');
    expect(component.canMarkReceived()).toBe(false);
    component.recoverPickup();
    expect(api.recoverBostaPickup).not.toHaveBeenCalled();

    setPermissions(
      RETURN_PERMISSIONS.update,
      RETURN_PERMISSIONS.markReceived,
      'shipping-labels.create',
    );
    component.recoverPickup();
    expect(api.recoverBostaPickup).toHaveBeenCalledWith(7, '00042', 3, expect.anything());
    expect(component.pickup()).toEqual(closed);
    expect(component.canMarkReceived()).toBe(true);
  });
});
