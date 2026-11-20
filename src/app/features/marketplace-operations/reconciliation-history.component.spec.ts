import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { TenantRolePermissionType } from '@domain/enums';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { OperationsApiService } from './operations-api.service';
import { OperationsPage } from './operations.models';
import { ReconciliationHistoryComponent } from './reconciliation-history.component';
import { ReconciliationCase } from './reconciliation.models';

describe('Tenant reconciliation history', () => {
  let fixture: ComponentFixture<ReconciliationHistoryComponent>;
  let route: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let routeData: { reconciliationArea: string };
  let session: SessionStore;
  const api = { reconciliationHistory: vi.fn(), reconciliationDetail: vi.fn() };

  const item = (refundId: number, tenantId = 7): ReconciliationCase => ({
    id: '5c2aadce-1725-4db4-8051-eefc1802d888',
    tenant_id: tenantId,
    refund_id: refundId,
    kind: 'refund_dispatch_unknown',
    state: 'needs_review',
    reason: 'refund_leg_unverified',
    owner_id: null,
    invoice_id: null,
    order_id: null,
    payment_id: null,
    payment_event_id: null,
    amount: '32.10',
    currency_id: null,
    provider: null,
    revision: 1,
    opened_at: '2026-11-19T09:00:00Z',
    due_at: null,
    resolved_at: null,
    actions: [],
  });

  const history = (...items: ReconciliationCase[]): OperationsPage<ReconciliationCase> => ({
    items,
    pagination: { total: items.length, last_page: 1, current_page: 1, per_page: 15, from: items.length ? 1 : null, to: items.length || null },
  });

  function signIn(tenantId: number, permission = true): void {
    session.setTenantAdmin({
      id: 3,
      tenant_id: tenantId,
      role: {
        permission_type: TenantRolePermissionType.CUSTOM,
        permissions: permission
          ? ['refund-reconciliation.show', 'payment-reconciliation.show']
          : [],
      },
    } as TenantAdmin);
  }

  beforeEach(async () => {
    route = new BehaviorSubject(convertToParamMap({ id: '30' }));
    routeData = { reconciliationArea: 'refund' };
    api.reconciliationHistory.mockReset().mockReturnValue(of(history(item(30))));
    api.reconciliationDetail.mockReset().mockReturnValue(of(item(30)));
    await TestBed.configureTestingModule({
      imports: [ReconciliationHistoryComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: OperationsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: route, snapshot: { data: routeData } },
        },
      ],
    }).compileComponents();
    session = TestBed.inject(SessionStore);
    signIn(7);
    fixture = TestBed.createComponent(ReconciliationHistoryComponent);
  });

  it('opens history for the exact refund and refuses a sibling refund returned by the API', () => {
    fixture.detectChanges();
    expect(api.reconciliationHistory).toHaveBeenCalledWith('refund-reconciliation', 30, 1);
    expect(fixture.componentInstance.result()?.cases?.items).toHaveLength(1);

    api.reconciliationHistory.mockReturnValue(of(history(item(30))));
    route.next(convertToParamMap({ id: '31' }));
    fixture.detectChanges();
    expect(api.reconciliationHistory).toHaveBeenCalledWith('refund-reconciliation', 31, 1);
    expect(fixture.componentInstance.result()?.cases).toBeNull();
  });

  it('clears the preceding tenant records immediately while a new history request is pending', () => {
    fixture.detectChanges();
    const next = new Subject<OperationsPage<ReconciliationCase>>();
    api.reconciliationHistory.mockReturnValue(next);
    signIn(8);
    expect(fixture.componentInstance.result()).toBeNull();
    fixture.detectChanges();
    next.next(history());
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'operations.finance.noSourceHistory',
    );
  });

  it('accepts hosted history that the API matched through the published payment intent', () => {
    fixture.destroy();
    routeData.reconciliationArea = 'payment';
    api.reconciliationHistory.mockReturnValue(
      of(
        history({
          ...item(0),
          kind: 'hosted_attempt_unknown',
          payment_id: null,
          refund_id: null,
          matched_source_id: 30,
        }),
      ),
    );
    fixture = TestBed.createComponent(ReconciliationHistoryComponent);
    fixture.detectChanges();

    expect(api.reconciliationHistory).toHaveBeenCalledWith('payment-reconciliation', 30, 1);
    expect(fixture.componentInstance.result()?.cases?.items).toHaveLength(1);
  });

  it('can retry an unavailable response and avoids requests after permission is removed', () => {
    api.reconciliationHistory.mockReturnValueOnce(throwError(() => new Error('unavailable')));
    fixture.detectChanges();
    expect(fixture.componentInstance.result()?.cases).toBeNull();
    fixture.componentInstance.retry();
    fixture.detectChanges();
    expect(fixture.componentInstance.result()?.cases?.items).toHaveLength(1);

    signIn(7, false);
    fixture.detectChanges();
    expect(fixture.componentInstance.result()).toBeNull();
    expect(api.reconciliationHistory).toHaveBeenCalledTimes(2);
  });
});
