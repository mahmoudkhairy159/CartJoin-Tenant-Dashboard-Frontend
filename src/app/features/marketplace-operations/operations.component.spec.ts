import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ServiceCaseKind, ServiceCaseStatus, TenantRolePermissionType } from '@domain/enums';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { OperationsCaseListComponent } from './operations-case-list.component';
import { OperationsSummaryComponent } from './operations-summary.component';
import { OperationsComponent } from './operations.component';
import { OperationsApiService } from './operations-api.service';
import { OperationsPage, QueueItem, ServiceCase } from './operations.models';

function serviceCase(id = 1): ServiceCase {
  return {
    id,
    kind: ServiceCaseKind.GENERAL,
    status: ServiceCaseStatus.OPEN,
    revision: 1,
    vendor_id: 2,
    vendor_name: 'Synthetic seller',
    title: 'Synthetic service concern',
    message: 'Review this synthetic concern.',
    order_id: null,
    document_id: null,
    source_reference: null,
    due_at: null,
    created_at: '2026-11-18T12:00:00Z',
    can_appeal: false,
    events: [],
  };
}

describe('Marketplace case panels', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OperationsSummaryComponent, OperationsCaseListComponent],
      providers: [
        provideTranslateStub(),
        { provide: SessionStore, useValue: { tenantAdmin: () => null } },
        { provide: PermissionService, useValue: { hasAny: () => true } },
      ],
    });
  });

  it('includes replies in the open count and opens queues only when unlocked', () => {
    const fixture = TestBed.createComponent(OperationsSummaryComponent);
    fixture.componentRef.setInput('summary', {
      cases: { open: 3, response_received: 2, warning: 1, overdue: 0 },
      pending_order_projections: 4,
    });
    fixture.componentRef.setInput('settled', true);
    fixture.componentRef.setInput('busy', true);
    const view = vi.fn();
    fixture.componentInstance.viewQueues.subscribe(view);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.operations-metric dd')?.textContent?.trim()).toBe('5');
    const button = host.querySelector<HTMLButtonElement>('.operations-projection-link button')!;
    button.click();
    expect(view).not.toHaveBeenCalled();
    fixture.componentRef.setInput('busy', false);
    fixture.detectChanges();
    button.click();
    expect(view).toHaveBeenCalledTimes(1);
  });

  it('retains the selected case and prevents changing it while review text is unsaved', () => {
    const fixture = TestBed.createComponent(OperationsCaseListComponent);
    fixture.componentRef.setInput('cases', {
      items: [serviceCase(11), serviceCase(12)],
      pagination: { total: 2, current_page: 1, last_page: 1, per_page: 15 },
    });
    fixture.componentRef.setInput('selectedId', 11);
    fixture.componentRef.setInput('selectionLocked', true);
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('showFilters', false);
    fixture.componentRef.setInput('filtersApplied', false);
    const select = vi.fn();
    fixture.componentInstance.selectCase.subscribe(select);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const rows = host.querySelectorAll<HTMLButtonElement>('.operations-case');
    expect(rows[0]?.getAttribute('aria-current')).toBe('true');
    rows[1]?.click();
    expect(select).not.toHaveBeenCalled();
    fixture.componentRef.setInput('selectionLocked', false);
    fixture.detectChanges();
    rows[1]?.click();
    expect(select).toHaveBeenCalledExactlyOnceWith(12);
  });
});

describe('Marketplace operations interaction safeguards', () => {
  const page = { items: [], pagination: { current_page: 1, last_page: 1, total: 0, per_page: 15, from: null, to: null } };
  let api: {
    summary: ReturnType<typeof vi.fn>;
    cases: ReturnType<typeof vi.fn>;
    detail: ReturnType<typeof vi.fn>;
    review: ReturnType<typeof vi.fn>;
    policies: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    reviewers: ReturnType<typeof vi.fn>;
    participants: ReturnType<typeof vi.fn>;
    queue: ReturnType<typeof vi.fn>;
    assign: ReturnType<typeof vi.fn>;
  };
  let component: OperationsComponent;
  beforeEach(() => {
    api = {
      summary: vi.fn().mockReturnValue(of(undefined)),
      cases: vi.fn().mockReturnValue(of(page)),
      detail: vi.fn().mockReturnValue(of(serviceCase())),
      review: vi.fn().mockReturnValue(of(serviceCase())),
      policies: vi.fn().mockReturnValue(of([])),
      publish: vi.fn(),
      reviewers: vi.fn().mockReturnValue(of([])),
      participants: vi.fn().mockReturnValue(of(page)),
      queue: vi.fn().mockReturnValue(of(page)),
      assign: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: OperationsApiService, useValue: api },
        { provide: I18nService, useValue: { language: signal('en') } },
      ],
    });
    component = TestBed.runInInjectionContext(() => new OperationsComponent());
    component.selected.set(serviceCase());
  });

  it('requires an explicit review outcome before sending a command', () => {
    component.message = 'An explanation that is long enough.';
    component.review();
    expect(api.review).not.toHaveBeenCalled();
  });
  it('keeps the same request key when retrying a lost review response', () => {
    api.review.mockReturnValue(
      throwError(() => ({ statusCode: 0, message: 'Network unavailable' })),
    );
    component.outcome = ServiceCaseStatus.WARNING;
    component.message = 'The evidence must be reviewed manually.';
    component.review();
    component.review();
    expect(api.review.mock.calls[0]?.[1].idempotency_key).toBe(
      api.review.mock.calls[1]?.[1].idempotency_key,
    );
    expect(component.message).toBe('The evidence must be reviewed manually.');
    component.message = 'A different explanation based on additional evidence.';
    component.review();
    expect(api.review.mock.calls[2]?.[1].idempotency_key).not.toBe(
      api.review.mock.calls[0]?.[1].idempotency_key,
    );
  });
  it('preserves the explanation and revision after a conflict instead of overwriting newer evidence', () => {
    api.review.mockReturnValue(
      throwError(() => ({ statusCode: 409, message: 'Refresh this case.' })),
    );
    component.outcome = ServiceCaseStatus.WARNING;
    component.message = 'This explanation must survive a stale revision.';
    component.review();
    expect(component.conflict()).toBe(true);
    expect(component.selected()?.revision).toBe(1);
    expect(component.message).toContain('must survive');
    expect(component.saved()).toBe(false);
  });
  it('does not let a slower earlier selection replace the current case', () => {
    const earlier = new Subject<ServiceCase>();
    const later = new Subject<ServiceCase>();
    api.detail.mockReturnValueOnce(earlier).mockReturnValueOnce(later);
    component.selectCase(1);
    component.selectCase(2);
    later.next(serviceCase(2));
    earlier.next(serviceCase(1));
    expect(component.selected()?.id).toBe(2);
  });
  it('does not let an old queue response replace a newer queue', () => {
    const oldQueue = new Subject<typeof page>();
    const newQueue = new Subject<typeof page>();
    api.queue.mockReturnValueOnce(oldQueue).mockReturnValueOnce(newQueue);
    component.loadQueue();
    component.queueKey = 'participation';
    component.loadQueue();
    newQueue.next({ ...page, pagination: { ...page.pagination, total: 7 } });
    oldQueue.next(page);
    expect(component.queue()?.pagination.total).toBe(7);
  });
  it('reloads finance from the new workspace and ignores old reconciliation rows', () => {
    const session = TestBed.inject(SessionStore);
    const actor = (tenant_id: number) =>
      ({
        id: 4,
        tenant_id,
        role: {
          permission_type: TenantRolePermissionType.CUSTOM,
          permissions: ['payment-reconciliation.show'],
        },
      }) as TenantAdmin;
    expect(component.queueKeys()).not.toContain('payment-reconciliation');
    session.setTenantAdmin(actor(8));
    TestBed.tick();
    expect(component.queueKeys()).toContain('payment-reconciliation');
    expect(component.queueKeys()).not.toContain('refund-reconciliation');
    component.selectTab('queues');
    const oldQueue = new Subject<OperationsPage<QueueItem>>();
    const newQueue = new Subject<OperationsPage<QueueItem>>();
    api.queue.mockReturnValueOnce(oldQueue).mockReturnValueOnce(newQueue);
    component.selectQueue('payment-reconciliation');
    const oldRow = { tenant_id: 8, case_id: 'case-8' } as QueueItem;
    oldQueue.next({ ...page, items: [oldRow] });
    component.openReconciliation(oldRow);
    expect(component.reconciliation()?.id).toBe('case-8');
    session.setTenantAdmin(actor(9));
    TestBed.tick();
    expect(component.reconciliation()).toBeNull();
    oldQueue.next({ ...page, items: [oldRow] });
    expect(component.queue()).toBeNull();
    newQueue.next(page);
    component.openReconciliation(oldRow);
    expect(component.reconciliation()).toBeNull();
  });
  it('removes an expiry requirement when its document type is no longer required', () => {
    component.toggleDocument(1, true);
    component.toggleDocument(1, true, true);
    component.toggleDocument(1, false);
    expect(component.policyDraft.required_document_types).toEqual([]);
    expect(component.policyDraft.required_expiry_types).toEqual([]);
  });
  it('does not submit the same command twice while the first request is pending', () => {
    api.review.mockReturnValue(new Subject<ServiceCase>());
    component.outcome = ServiceCaseStatus.RESOLVED;
    component.message = 'A clear resolution after reviewing the evidence.';
    component.review();
    component.review();
    expect(api.review).toHaveBeenCalledTimes(1);
    expect(component.busy()).toBe(true);
  });
  it('does not clear or truncate an existing deadline when only changing the reviewer', () => {
    api.assign.mockReturnValue(of(serviceCase()));
    component.selected.set({ ...serviceCase(), due_at: '2026-11-20T12:00:31Z' });
    component.ownerId = 8;
    component.message = 'A different responsible reviewer will handle this concern.';
    component.assign();
    expect(api.assign.mock.calls[0]?.[1]).not.toHaveProperty('due_at');
  });
  it('keeps the explanation through a conflict refresh and requires choosing the outcome again', () => {
    component.message = 'Preserve this explanation while reading the current evidence.';
    component.outcome = ServiceCaseStatus.WARNING;
    component.selectCase(1, true);
    expect(component.message).toContain('Preserve this explanation');
    expect(component.outcome).toBeNull();
  });
  it('protects an unsent review from selecting another case or leaving the screen', () => {
    component.message = 'An unsent review explanation.';
    component.selectCase(2);
    expect(api.detail).not.toHaveBeenCalled();
    expect(component.hasUnsavedChanges()).toBe(true);
    component.discardReview();
    expect(component.hasUnsavedChanges()).toBe(false);
  });
  it('requires an explicit date change before clearing a case deadline', () => {
    api.assign.mockReturnValue(of(serviceCase()));
    component.ownerId = 8;
    component.dueChanged = true;
    component.dueDate = '';
    component.message = 'The previous due date is removed after manual review.';
    component.assign();
    expect(api.assign.mock.calls[0]?.[1].due_at).toBeNull();
  });
  it('removes old queue rows while changing sources so they cannot open a case for the wrong source', () => {
    api.queue.mockReturnValue(new Subject());
    component.queue.set({
      ...page,
      items: [
        {
          queue_id: 9,
          tenant_id: 1,
          vendor_id: 2,
          vendor_name: 'Named vendor',
          source_id: 34,
          observed_at: null,
        },
      ],
    });
    component.loadQueue();
    expect(component.queue()).toBeNull();
    component.beginCase({
      queue_id: 9,
      tenant_id: 1,
      vendor_id: 2,
      vendor_name: 'Named vendor',
      source_id: 34,
      observed_at: null,
    });
    expect(component.composing()).toBe(false);
  });
  it('keeps a queue case attached to the selected source rather than asking for raw identifiers', () => {
    component.queueKey = 'late-dispatch';
    component.beginCase({
      queue_id: 9,
      tenant_id: 1,
      vendor_id: 2,
      vendor_name: 'Named vendor',
      source_id: 34,
      observed_at: null,
    });
    expect(component.sourceLocked()).toBe(true);
    expect(component.draft.kind).toBe(ServiceCaseKind.LATE_DISPATCH);
    expect(component.draft.source_id).toBe(34);
    expect(component.participants()[0]?.name).toBe('Named vendor');
  });
});
