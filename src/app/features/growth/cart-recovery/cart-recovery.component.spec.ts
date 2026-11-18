import { signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ToastService } from '@core/notifications/toast.service';
import { I18nService } from '@core/i18n/i18n.service';
import '@core/i18n/app-locale';
import {
  CartRecoveryApiService,
  CartRecoveryPage,
  CartRecoveryRow,
} from './cart-recovery-api.service';
import { CartRecoveryComponent } from './cart-recovery.component';

function row(overrides: Partial<CartRecoveryRow> = {}): CartRecoveryRow {
  return {
    id: 17,
    cart_reference: 81,
    status: 'retry',
    reason: 'attempt_failed',
    channel: 'email',
    attempts: 1,
    maximum_attempts: 3,
    action_at: '2026-11-18T10:00:00Z',
    available_at: '2026-11-18T10:01:00Z',
    deadline_at: '2026-11-20T10:00:00Z',
    accepted_test_at: null,
    can_retry: true,
    ...overrides,
  };
}
function page(items = [row()], current = 1, last = 2): CartRecoveryPage {
  return {
    items,
    current_page: current,
    last_page: last,
    total: items.length,
    enabled: true,
    test_adapter_only: true,
  };
}
describe('Tenant cart recovery operator decisions', () => {
  function setup(overrides = {}, initialLanguage: 'en' | 'ar' = 'en') {
    const api = {
      list: vi.fn().mockReturnValue(of(page())),
      retry: vi.fn().mockReturnValue(of({ queued_for_recheck: true })),
      ...overrides,
    };
    const answer = new Subject<boolean>();
    const dialog = { open: vi.fn().mockReturnValue({ afterClosed: () => answer }) };
    const toast = { success: vi.fn(), error: vi.fn() };
    const allowed = signal(true);
    const language = signal<'en' | 'ar'>(initialLanguage);
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ lang: 'en' }),
        { provide: CartRecoveryApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: toast },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: vi.fn(() => allowed()) } },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
      ],
    });
    const fixture = TestBed.createComponent(CartRecoveryComponent);
    fixture.detectChanges();
    return {
      fixture,
      component: fixture.componentInstance,
      api,
      answer,
      dialog,
      toast,
      allowed,
      language,
    };
  }
  it('updates all three retained timestamps when language changes without reloading recovery data', () => {
    const item = row({ accepted_test_at: '2026-11-18T11:00:00Z' });
    const { fixture, component, api, language } = setup({
      list: vi.fn().mockReturnValue(of(page([item]))),
    });
    const timestamps = [item.action_at, item.deadline_at, item.accepted_test_at!];
    const displayedDates = () =>
      [...fixture.nativeElement.querySelectorAll('dl dd bdi')]
        .slice(1)
        .map((element: Element) => element.textContent!.trim());
    const english = displayedDates();
    expect(english).toEqual(timestamps.map((value) => formatDate(value, 'medium', 'en')));
    language.set('ar');
    fixture.detectChanges();
    const arabic = displayedDates();
    expect(arabic).toEqual(timestamps.map((value) => formatDate(value, 'medium', 'ar')));
    expect(arabic).not.toEqual(english);
    expect(arabic.join(' ')).not.toMatch(/Nov|AM|PM/);
    expect(component.data()!.items[0]).toEqual(item);
    expect(api.list).toHaveBeenCalledTimes(1);
    language.set('en');
    fixture.detectChanges();
    expect(displayedDates()).toEqual(english);
    expect(api.list).toHaveBeenCalledTimes(1);
  });
  it('uses the selected Arabic language on initial render', () => {
    const item = row({ accepted_test_at: '2026-11-18T11:00:00Z' });
    const { fixture } = setup({ list: vi.fn().mockReturnValue(of(page([item]))) }, 'ar');
    const date = fixture.nativeElement.querySelectorAll('dl dd bdi')[1] as HTMLElement;
    expect(date.textContent!.trim()).toBe(formatDate(item.action_at, 'medium', 'ar'));
    expect(date.textContent).not.toContain('Nov');
  });
  it('shows loading, then failed read as an error rather than an empty successful list', () => {
    const response = new Subject<CartRecoveryPage>();
    const { fixture, component, api } = setup({ list: vi.fn().mockReturnValue(response) });
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
    expect(api.retry).not.toHaveBeenCalled();
    response.error(new Error('offline'));
    fixture.detectChanges();
    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.recovery-empty')).toBeNull();
    api.list.mockReturnValue(of(page([], 1, 1)));
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.recovery-empty')).not.toBeNull();
  });
  it('uses the selected page and clears an old retry selection before loading another page', () => {
    const { fixture, component, api } = setup();
    component.select(17);
    component.form.controls.reason.setValue('Reviewed this retry.');
    api.list.mockReturnValue(of(page([row({ id: 18 })], 2, 2)));
    const buttons = [
      ...fixture.nativeElement.querySelectorAll('.recovery-pagination button'),
    ] as HTMLButtonElement[];
    expect(buttons[0]!.disabled).toBe(true);
    buttons[1]!.click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenLastCalledWith(2);
    expect(component.page()).toBe(2);
    expect(component.selected()).toBeNull();
    expect(
      (
        fixture.nativeElement.querySelectorAll(
          '.recovery-pagination button',
        )[1] as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it('hides retry for terminal rows and operators without retry permission', () => {
    const { fixture, api, allowed, component } = setup({
      list: vi
        .fn()
        .mockReturnValue(
          of(page([row(), row({ id: 18, can_retry: false, status: 'accepted_test' })])),
        ),
    });
    const works = fixture.nativeElement.querySelectorAll('[data-testid="cart-recovery-work"]');
    expect(works[0].querySelector('app-action-button')).not.toBeNull();
    expect(works[1].querySelector('app-action-button')).toBeNull();
    allowed.set(false);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="cart-recovery-work"] app-action-button'),
    ).toBeNull();
    expect(component.selected()).toBeNull();
    expect(api.retry).not.toHaveBeenCalled();
  });
  it('requires a meaningful reason and discards the earlier row reason when selection changes', () => {
    const { component, dialog } = setup();
    component.select(17);
    component.form.controls.reason.setValue('   ');
    component.retry();
    expect(dialog.open).not.toHaveBeenCalled();
    component.form.controls.reason.setValue('Investigated the earlier failure.');
    component.select(18);
    expect(component.form.controls.reason.value).toBe('');
    component.retry();
    expect(dialog.open).not.toHaveBeenCalled();
  });
  it('does not queue a retry until confirmation, submits only trimmed reason, then reloads', () => {
    const { component, api, answer, dialog, toast } = setup();
    component.select(17);
    component.form.controls.reason.setValue('  Verified customer consent again.  ');
    component.retry();
    expect(dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ body: 'cartRecovery.confirm', destructive: false }),
      }),
    );
    expect(api.retry).not.toHaveBeenCalled();
    answer.next(true);
    expect(api.retry).toHaveBeenCalledWith(17, 'Verified customer consent again.');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('cartRecovery.queued');
    expect(component.selected()).toBeNull();
  });
  it('keeps a cancelled confirmation mutation-free', () => {
    const { component, api, answer, toast } = setup();
    component.select(17);
    component.form.controls.reason.setValue('Reviewed delivery constraints.');
    component.retry();
    answer.next(false);
    answer.complete();
    expect(api.retry).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(1);
  });
  it('surfaces retry rejection without claiming queued work', () => {
    const { component, api, answer, toast } = setup({
      retry: vi
        .fn()
        .mockReturnValue(throwError(() => ({ message: 'Work is no longer retryable' }))),
    });
    component.select(17);
    component.form.controls.reason.setValue('Reviewed delivery constraints.');
    component.retry();
    answer.next(true);
    answer.complete();
    expect(toast.error).toHaveBeenCalledWith('Work is no longer retryable');
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(component.selected()).toBe(17);
  });
});
