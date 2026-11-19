import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrderDraft, OrderDraftPage } from '../../models/order-servicing.models';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith, tenantAdminWithPermissions } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrderDraftsComponent } from './order-drafts.component';

const draft: OrderDraft = {
  id: '06a6c0dd-1b1f-4003-a177-5740d0dbb441',
  user_id: 42,
  status: 'open',
  share_url: 'https://store.example.test/order-drafts/06a6c0dd-1b1f-4003-a177-5740d0dbb441',
  items: [{ variant_id: 5, product_name: 'A product', variant_name: null, quantity: 2 }],
};

const emptyCohort: OrderDraftPage['last_30_days'] = {
  created: 0,
  placed: 0,
  paid: 0,
  reminders_requested: 0,
  reminders_sent: 0,
  reminders_suppressed: 0,
};

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

describe('OrderDrafts reminder controls', () => {
  let fixture: ComponentFixture<OrderDraftsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderDraftsComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations(), provideRouter([]), provideTranslateStub(),
        { provide: UsersApiService, useValue: { pickerSource: () => of(undefined) } },
        { provide: ProductsApiService, useValue: { pickerSource: () => of(undefined) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render(): void {
    fixture = TestBed.createComponent(OrderDraftsComponent);
    fixture.detectChanges();
  }

  function getList() {
    return http.expectOne({ url: apiUrl('/order-drafts?page=1'), method: 'GET' });
  }

  function flushList(items: OrderDraft[] = [], counts = emptyCohort): void {
    getList().flush(envelope({ available: true, items, pagination: { current_page: 1, last_page: 1, total: items.length }, last_30_days: counts }));
    fixture.detectChanges();
  }

  function fillDraft(): void {
    const form = fixture.componentInstance.form;
    form.controls.user_id.setValue(42, { emitModelToViewChange: false });
    form.controls.items.at(0).setValue({ variant_id: 5, quantity: 2 }, { emitEvent: false });
  }

  function saveDraft() {
    fixture.componentInstance.save();
    return http.expectOne({ url: apiUrl('/order-drafts'), method: 'POST' });
  }

  function optIn(): HTMLInputElement {
    return fixture.nativeElement.querySelector('#draft-remind-buyer');
  }

  it('keeps zero cohort counts visible and creates drafts without reminders by default', () => {
    signInWith([ORDER_PERMISSIONS.manageDrafts]);
    render();
    flushList();
    expect(fixture.componentInstance.page()?.last_30_days).toEqual(emptyCohort);
    expect(fixture.nativeElement.textContent).toContain('orders.drafts.reminders.empty-cohort');
    expect(optIn().checked).toBe(false);
    fillDraft();

    const request = saveDraft();
    expect(request.request.body).toEqual({ user_id: 42, items: [{ variant_id: 5, quantity: 2 }], request_key: expect.any(String) });
    request.flush(envelope(draft));
    flushList([draft]);
  });

  it('preserves one replay key for opted-in retries and displays the scheduled inbox state', () => {
    signInWith([ORDER_PERMISSIONS.manageDrafts]);
    render();
    flushList();
    optIn().click();
    fillDraft();

    const first = saveDraft();
    expect(first.request.body.remind_buyer).toBe(true);
    first.flush({ message: 'A temporary failure' }, { status: 503, statusText: 'Unavailable' });
    const retry = saveDraft();
    expect(retry.request.body).toEqual(first.request.body);
    const saved: OrderDraft = {
      ...draft,
      reminder: { status: 'scheduled', scheduled_for: '2026-11-19T18:00:00Z', sent_at: null, suppressed_at: null },
    };
    retry.flush(envelope(saved));
    const counts = { created: 6, placed: 4, paid: 2, reminders_requested: 3, reminders_sent: 1, reminders_suppressed: 1 };
    flushList([
      saved,
      { ...draft, id: 'sent-draft', reminder: { status: 'sent', scheduled_for: '2026-11-19T16:00:00Z', sent_at: '2026-11-19T16:00:00Z', suppressed_at: null } },
      { ...draft, id: 'revoked-draft', status: 'revoked', share_url: null, reminder: { status: 'suppressed', scheduled_for: '2026-11-19T18:00:00Z', sent_at: null, suppressed_at: '2026-11-19T15:00:00Z' } },
    ], counts);

    expect(fixture.componentInstance.page()?.last_30_days).toEqual(counts);
    expect(fixture.nativeElement.textContent).toContain('orders.drafts.reminders.status.scheduled');
    expect(fixture.nativeElement.textContent).toContain('orders.drafts.reminders.status.sent');
    expect(fixture.nativeElement.textContent).toContain('orders.drafts.reminders.status.suppressed');
    expect(fixture.nativeElement.textContent).toContain('orders.drafts.reminders.cohort');
    expect(optIn().checked).toBe(false);
  });

  it('cancels a write and clears reminder and private draft data when the workspace changes', () => {
    const session = signInWith([ORDER_PERMISSIONS.manageDrafts]);
    render();
    flushList([draft]);
    expect(fixture.nativeElement.textContent).toContain('A product');
    optIn().click();
    fillDraft();
    const oldWrite = saveDraft();

    session.setTenantAdmin({ ...tenantAdminWithPermissions([ORDER_PERMISSIONS.manageDrafts]), tenant_id: 2 });
    fixture.detectChanges();
    expect(oldWrite.cancelled).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('A product');
    flushList();
    expect(optIn().checked).toBe(false);
    expect(fixture.componentInstance.form.controls.user_id.value).toBeNull();
  });
});
