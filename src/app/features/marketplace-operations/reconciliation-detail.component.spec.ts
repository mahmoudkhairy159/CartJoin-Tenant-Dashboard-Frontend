import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ToastService } from '@core/notifications/toast.service';
import { TenantRolePermissionType } from '@domain/enums';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { OperationsApiService } from './operations-api.service';
import { ReconciliationDetailComponent } from './reconciliation-detail.component';
import { ReconciliationCase, ReconciliationSelection } from './reconciliation.models';

const selection: ReconciliationSelection = {
  queue: 'refund-reconciliation',
  id: '5c2aadce-1725-4db4-8051-eefc1802d888',
  tenantId: 8,
};
const item: ReconciliationCase = {
  id: selection.id,
  tenant_id: 8,
  kind: 'refund_dispatch_unknown',
  state: 'needs_review',
  reason: 'refund_leg_unverified',
  owner_id: null,
  invoice_id: 17,
  order_id: 24,
  refund_id: 30,
  payment_id: 22,
  payment_event_id: null,
  amount: '32.10',
  currency_id: 5,
  provider: 'paymob',
  revision: 4,
  opened_at: '2026-11-19T09:00:00Z',
  due_at: null,
  resolved_at: null,
  actions: ['assign', 'request-check', 'submit-evidence', 'replace-failed-leg'],
  events: [],
};

describe('Tenant finance reconciliation detail', () => {
  let fixture: ComponentFixture<ReconciliationDetailComponent>;
  let component: ReconciliationDetailComponent;
  let session: SessionStore;
  let confirmation: Subject<boolean>;
  const api = {
    reconciliationDetail: vi.fn(),
    reconciliationCommand: vi.fn(),
  };

  function role(...permissions: PermissionKey[]): void {
    session.setTenantAdmin({
      id: 4,
      tenant_id: 8,
      role: { permission_type: TenantRolePermissionType.CUSTOM, permissions },
    } as TenantAdmin);
  }

  beforeEach(async () => {
    api.reconciliationDetail.mockReset().mockReturnValue(of(item));
    api.reconciliationCommand.mockReset().mockReturnValue(of({ ...item, revision: 5 }));
    confirmation = new Subject();
    await TestBed.configureTestingModule({
      imports: [ReconciliationDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: OperationsApiService, useValue: api },
        {
          provide: MatDialog,
          useValue: { open: () => ({ afterClosed: () => confirmation }) },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();
    session = TestBed.inject(SessionStore);
    role('refund-reconciliation.show', 'refund-reconciliation.review');
    fixture = TestBed.createComponent(ReconciliationDetailComponent);
    fixture.componentRef.setInput('selection', selection);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('requires matching permission and enables only current server actions', () => {
    role('refund-reconciliation.show');
    component.submit('request-check');
    expect(api.reconciliationCommand).not.toHaveBeenCalled();
    role('refund-reconciliation.show', 'refund-reconciliation.review');
    component.submit('request-check');
    expect(api.reconciliationCommand).toHaveBeenCalledWith(selection, 'request-check', {
      revision: 4,
      request_key: expect.any(String),
    });
    fixture.detectChanges();
    expect(api.reconciliationDetail).toHaveBeenCalledTimes(2);
  });

  it('renders the leg amount and gates links to the exact payment and refund records', () => {
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('32.10');
    expect(host.textContent).toContain('operations.finance.emptyHistory');
    expect(host.querySelector('a[href="/payments?paymentId=22"]')).toBeNull();
    expect(host.querySelector('a[href="/refunds/30"]')).toBeNull();

    role('refund-reconciliation.show', 'payments.show', 'refunds.show');
    fixture.detectChanges();
    expect(host.querySelector('a[href="/payments?paymentId=22"]')?.textContent).toContain('#22');
    expect(host.querySelector('a[href="/refunds/30"]')?.textContent).toContain('#30');
  });

  it('validates evidence and reuses the same action identity after a lost response', () => {
    api.reconciliationCommand.mockReturnValue(throwError(() => ({ statusCode: 0 })));
    component.submit('submit-evidence');
    component.eventId.set(-1);
    component.submit('submit-evidence');
    component.eventId.set(null);
    component.reference.set('invalid reference');
    component.submit('submit-evidence');
    expect(api.reconciliationCommand).not.toHaveBeenCalled();
    component.reference.set('');
    component.eventId.set(31);
    component.submit('submit-evidence');
    component.submit('submit-evidence');
    const first = api.reconciliationCommand.mock.calls[0]?.[2];
    expect(first).toEqual({ request_key: expect.any(String), revision: 4, event_id: 31 });
    expect(api.reconciliationCommand.mock.calls[1]?.[2]).toEqual(first);
    component.reference.set('  ref-2  ');
    component.submit('submit-evidence');
    expect(api.reconciliationCommand.mock.calls[2]?.[2]).toEqual({
      request_key: expect.any(String),
      revision: 4,
      event_id: 31,
      reference: 'ref-2',
    });
    expect(api.reconciliationCommand.mock.calls[2]?.[2].request_key).not.toBe(first.request_key);
  });

  it('blocks commands after a conflict until the latest revision has been read', () => {
    api.reconciliationCommand.mockReturnValue(throwError(() => ({ statusCode: 409 })));
    component.submit('assign');
    component.submit('assign');
    expect(api.reconciliationCommand).toHaveBeenCalledTimes(1);
    expect(component.stale()).toBe(true);
    api.reconciliationDetail.mockReturnValue(of({ ...item, revision: 7 }));
    component.reload();
    fixture.detectChanges();
    expect(component.stale()).toBe(false);
    component.submit('assign');
    expect(api.reconciliationCommand.mock.calls[1]?.[2].revision).toBe(7);
  });

  it('requires retry permission and confirmation for a replacement refund', () => {
    component.confirmReplacement();
    confirmation.next(true);
    expect(api.reconciliationCommand).not.toHaveBeenCalled();
    role('refund-reconciliation.show', 'refund-reconciliation.retry');
    component.confirmReplacement();
    expect(api.reconciliationCommand).not.toHaveBeenCalled();
    confirmation.next(true);
    expect(api.reconciliationCommand).toHaveBeenCalledWith(selection, 'replace-failed-leg', {
      revision: 4,
      request_key: expect.any(String),
    });
  });

  it('distinguishes queued replacement dispatch from provider verification', () => {
    api.reconciliationDetail.mockReturnValue(
      of({
        ...item,
        state: 'checking',
        actions: [],
        events: [
          {
            id: 8,
            type: 'replacement_requested',
            reason: null,
            actor_id: 4,
            created_at: item.opened_at,
          },
          { id: 7, type: 'check_requested', reason: null, actor_id: 4, created_at: item.opened_at },
        ],
      }),
    );
    component.reload();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('operations.finance.replacementAccepted');
    expect(host.textContent).not.toContain('operations.finance.checkAccepted');
  });

  it('retains no case data from a different tenant', () => {
    api.reconciliationDetail.mockReturnValue(of({ ...item, tenant_id: 9 }));
    component.reload();
    fixture.detectChanges();
    expect(component.record()).toBeNull();
    expect(component.error()).toBe('operations.finance.detailError');
  });
});
