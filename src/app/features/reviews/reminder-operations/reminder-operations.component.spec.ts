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
  ReminderDetail,
  ReminderListing,
  ReminderWork,
  ReminderOperationsApiService,
} from './reminder-operations-api.service';
import { ReminderOperationsComponent } from './reminder-operations.component';

const stamp = '2026-11-19T12:34:56Z';
function work(overrides: Partial<ReminderWork> = {}): ReminderWork {
  return {
    id: 17,
    order_reference: 81,
    status: 'retry',
    reason: 'transport_unavailable',
    attempts: 2,
    maximum_attempts: 5,
    due_at: stamp,
    available_at: stamp,
    deadline_at: '2026-11-26T12:34:56Z',
    accepted_test_at: null,
    in_app_available_at: stamp,
    can_retry: true,
    legacy_transport_unknown: false,
    channels: [
      {
        channel: 'in_app',
        status: 'in_app_available',
        reason: null,
        attempts: 0,
        available_at: stamp,
        accepted_test_at: null,
        in_app_available_at: stamp,
      },
      {
        channel: 'sms_test',
        status: 'retry',
        reason: 'transport_unavailable',
        attempts: 2,
        available_at: stamp,
        accepted_test_at: null,
        in_app_available_at: null,
      },
    ],
    ...overrides,
  };
}
function listing(items = [work()], current = 1, last = 2): ReminderListing {
  return {
    items,
    current_page: current,
    last_page: last,
    total: items.length,
    enabled: false,
    test_adapter_only: true,
  };
}
function detail(record = work()): ReminderDetail {
  return {
    work: record,
    channels: record.channels,
    attempts: {
      items: [
        {
          id: 3,
          attempted_at: stamp,
          channel: 'sms_test',
          outcome: 'failed',
          reason: 'transport_unavailable',
        },
      ],
      current_page: 1,
      last_page: 1,
      total: 1,
    },
  };
}
describe('Review reminder operator decisions', () => {
  function setup(overrides = {}) {
    const api = {
      list: vi.fn().mockReturnValue(of(listing())),
      show: vi.fn().mockReturnValue(of(detail())),
      retry: vi.fn().mockReturnValue(of({ queued_for_recheck: true })),
      ...overrides,
    };
    const answer = new Subject<boolean>();
    const dialog = { open: vi.fn().mockReturnValue({ afterClosed: () => answer }) };
    const toast = { success: vi.fn(), error: vi.fn() };
    const allowed = signal(true);
    const language = signal<'en' | 'ar'>('en');
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ lang: 'en' }),
        { provide: ReminderOperationsApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: toast },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: vi.fn(() => allowed()) } },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
      ],
    });
    const fixture = TestBed.createComponent(ReminderOperationsComponent);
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
  it('distinguishes a failed read from an empty successful list and never mutates on initial read', () => {
    const pending = new Subject<ReminderListing>();
    const { fixture, component, api } = setup({ list: vi.fn().mockReturnValue(pending) });
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
    expect(api.retry).not.toHaveBeenCalled();
    pending.error(new Error('offline'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.empty')).toBeNull();
    api.list.mockReturnValue(of(listing([], 1, 1)));
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.empty')).not.toBeNull();
  });
  it('keeps previous rows and same-record detail visible during refresh', () => {
    const { fixture, component, api } = setup();
    const list = new Subject<ReminderListing>();
    api.list.mockReturnValueOnce(list);
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(component.data()?.items[0]?.id).toBe(17);
    list.next(listing());

    component.inspect(17);
    const record = new Subject<ReminderDetail>();
    api.show.mockReturnValueOnce(record);
    component.inspect(17, 2);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(component.detail()?.work.id).toBe(17);
    record.next(detail());
  });
  it('uses server pages and clears a selected detail before another page is read', () => {
    const { fixture, component, api } = setup();
    component.inspect(17);
    fixture.detectChanges();
    api.list.mockReturnValue(of(listing([work({ id: 18 })], 2, 2)));
    const buttons = fixture.nativeElement.querySelectorAll(
      'section > .pagination button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons[0]!.disabled).toBe(true);
    buttons[1]!.click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenLastCalledWith(2);
    expect(component.selected()).toBeNull();
    expect(component.detail()).toBeNull();
  });
  it('ignores late earlier list and detail responses instead of showing another selected request', () => {
    const first = new Subject<ReminderListing>(),
      second = new Subject<ReminderListing>();
    const { component, api } = setup({
      list: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
    });
    component.load(2);
    second.next(listing([work({ id: 18 })], 2, 2));
    first.next(listing());
    expect(component.data()?.items[0]?.id).toBe(18);
    const former = new Subject<ReminderDetail>(),
      current = new Subject<ReminderDetail>();
    api.show.mockReturnValueOnce(former).mockReturnValueOnce(current);
    component.inspect(17);
    component.inspect(18);
    current.next(detail(work({ id: 18 })));
    former.next(detail());
    expect(component.detail()?.work.id).toBe(18);
    component.close();
    expect(component.selected()).toBeNull();
  });
  it('shows a detail failure and treats a missing success body as unavailable rather than an empty record', () => {
    const { fixture, component, api } = setup({
      show: vi.fn().mockReturnValue(throwError(() => new Error('not found'))),
    });
    component.inspect(17);
    fixture.detectChanges();
    expect(component.detailError()).toBe(true);
    expect(fixture.nativeElement.querySelector('.detail [role="alert"]')).not.toBeNull();
    api.show.mockReturnValue(of(undefined));
    component.inspect(17);
    expect(component.detailError()).toBe(true);
    expect(component.detail()).toBeNull();
  });
  it('paginates recorded attempts without replacing the chosen request or its draft reason', () => {
    const { component, api } = setup();
    component.inspect(17);
    component.form.controls.reason.setValue('Reviewed current eligibility.');
    component.inspect(17, 2);
    expect(api.show).toHaveBeenLastCalledWith(17, 2);
    expect(component.form.controls.reason.value).toBe('Reviewed current eligibility.');
    component.inspect(18);
    expect(component.form.controls.reason.value).toBe('');
  });
  it('treats failed history pagination as unavailable, never as an empty successful history', () => {
    const { fixture, component, api } = setup();
    component.inspect(17);
    api.show.mockReturnValue(throwError(() => new Error('offline')));
    component.inspect(17, 2);
    fixture.detectChanges();
    expect(component.detailError()).toBe(true);
    expect(fixture.nativeElement.querySelector('.detail [role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.history')).toBeNull();
  });
  it.each(['legacy_transport_unknown', 'legacy_pending_unknown'])(
    'keeps %s read-only and does not fabricate a missing deadline',
    (status) => {
      const legacy = work({
        status,
        can_retry: true,
        legacy_transport_unknown: status === 'legacy_transport_unknown',
        deadline_at: null,
        channels: [],
      });
      const { fixture, component, api, dialog } = setup({
        show: vi.fn().mockReturnValue(of(detail(legacy))),
      });
      component.inspect(17);
      component.form.controls.reason.setValue('A fabricated retry must never run.');
      component.retry();
      fixture.detectChanges();
      expect(dialog.open).not.toHaveBeenCalled();
      expect(api.retry).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('.retry-form')).toBeNull();
      expect(fixture.nativeElement.querySelector('.detail').textContent).toContain(
        'reviewReminders.unknownDate',
      );
    },
  );
  it('hides the retry form when the operator lacks its separate permission', () => {
    const { fixture, component, allowed } = setup();
    component.inspect(17);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.retry-form')).not.toBeNull();
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.retry-form')).toBeNull();
  });
  it('requires a valid reason and waits for confirmation before posting only the trimmed reason for the request id', () => {
    const { component, api, answer, dialog, toast } = setup();
    component.inspect(17);
    component.form.controls.reason.setValue('   ');
    component.retry();
    expect(dialog.open).not.toHaveBeenCalled();
    component.form.controls.reason.setValue('x'.repeat(501));
    component.retry();
    expect(dialog.open).not.toHaveBeenCalled();
    component.form.controls.reason.setValue('  Rechecked consent and current contact.  ');
    component.retry();
    expect(api.retry).not.toHaveBeenCalled();
    expect(component.detail()?.work.maximum_attempts).toBe(5);
    answer.next(true);
    answer.complete();
    expect(api.retry).toHaveBeenCalledWith(17, 'Rechecked consent and current contact.');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('reviewReminders.queued');
  });
  it('does not submit a cancelled confirmation', () => {
    const { component, api, answer } = setup();
    component.inspect(17);
    component.form.controls.reason.setValue('Reviewed current eligibility.');
    component.retry();
    answer.next(false);
    answer.complete();
    expect(api.retry).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(1);
  });
  it('does not execute a confirmation for a request whose selection changed while the dialog was open', () => {
    const { component, api, answer, toast } = setup();
    component.inspect(17);
    component.form.controls.reason.setValue('Reviewed eligibility.');
    component.retry();
    api.show.mockReturnValue(of(detail(work({ id: 18 }))));
    component.inspect(18);
    answer.next(true);
    answer.complete();
    expect(api.retry).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(component.detail()?.work.id).toBe(18);
  });
  it('blocks duplicate retries while a confirmed request is in flight and reloads fresh state after completion', () => {
    const response = new Subject<{ queued_for_recheck: boolean }>();
    const { component, api, answer } = setup({ retry: vi.fn().mockReturnValue(response) });
    component.inspect(17);
    component.form.controls.reason.setValue('Reviewed eligibility.');
    component.retry();
    answer.next(true);
    expect(component.retrying()).toBe(true);
    api.show.mockReturnValue(of(detail(work({ id: 18 }))));
    component.inspect(18);
    component.form.controls.reason.setValue('Different request.');
    component.retry();
    expect(api.retry).toHaveBeenCalledTimes(1);
    expect(api.retry).toHaveBeenCalledWith(17, 'Reviewed eligibility.');
    response.next({ queued_for_recheck: true });
    response.complete();
    expect(component.retrying()).toBe(false);
    expect(component.selected()).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
  it('refreshes stale eligibility after a rejected retry without claiming that work was queued', () => {
    const { component, api, answer, toast } = setup({
      retry: vi
        .fn()
        .mockReturnValue(throwError(() => ({ message: 'The request is no longer retryable' }))),
    });
    component.inspect(17);
    component.form.controls.reason.setValue('Reviewed current eligibility.');
    component.retry();
    answer.next(true);
    answer.complete();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('The request is no longer retryable');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(component.selected()).toBeNull();
  });
  it('reactively formats request, channel and history dates for Arabic without another API request', () => {
    const { fixture, component, language, api } = setup();
    component.inspect(17);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(formatDate(stamp, 'medium', 'en'));
    language.set('ar');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(formatDate(stamp, 'medium', 'ar'));
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(api.show).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('bdi[dir="ltr"]').textContent.trim()).toBe('2/5');
  });
  it('keeps channel outcomes separate and never renders unknown wire values as messages', () => {
    const record = work({
      reason: 'private-address@example.test',
      channels: [
        {
          channel: 'sms_test',
          status: 'accepted_test',
          reason: null,
          attempts: 1,
          available_at: stamp,
          accepted_test_at: stamp,
          in_app_available_at: null,
        },
      ],
    });
    const { fixture, component } = setup({ list: vi.fn().mockReturnValue(of(listing([record]))) });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('private-address@example.test');
    expect(fixture.nativeElement.textContent).toContain('reviewReminders.status.accepted_test');
    expect(component.statusKey('untrusted-private-state')).toBe('reviewReminders.status.unknown');
    expect(component.channelKey('untrusted-private-channel')).toBe(
      'reviewReminders.channel.unknown',
    );
  });
});
