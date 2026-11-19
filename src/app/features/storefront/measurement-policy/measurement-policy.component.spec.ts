import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { MeasurementPolicyApiService } from './measurement-policy-api.service';
import { MeasurementPolicyComponent } from './measurement-policy.component';
const p = {
  scope_key: 'a'.repeat(64),
  enabled: false,
  notice_version: 1,
  notice: { en: 'Notice', ar: 'إشعار' },
  journey_seconds: 86400,
};
describe('Optional storefront measurement availability', () => {
  function setup(overrides = {}) {
    const api = {
      read: vi.fn().mockReturnValue(of(p)),
      save: vi.fn().mockReturnValue(of({ ...p, enabled: true, notice_version: 2 })),
      ...overrides,
    };
    const language = signal<'en' | 'ar'>('en'),
      allowed = signal(true);
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService({ lang: 'en' }),
        { provide: MeasurementPolicyApiService, useValue: api },
        { provide: I18nService, useValue: { language: language.asReadonly() } },
        { provide: SessionStore, useValue: { tenantAdmin: signal(null) } },
        { provide: PermissionService, useValue: { hasAny: () => allowed() } },
      ],
    });
    const fixture = TestBed.createComponent(MeasurementPolicyComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, api, language, allowed };
  }
  it('starts from actual off policy and requires a separate explicit save', () => {
    const { component, api, fixture } = setup();
    expect(component.policy()?.enabled).toBe(false);
    expect(api.save).not.toHaveBeenCalled();
    component.enabled.set(true);
    expect(component.policy()?.enabled).toBe(false);
    component.save();
    fixture.detectChanges();
    expect(api.save).toHaveBeenCalledWith(true, 1);
    expect(component.policy()?.notice_version).toBe(2);
    expect(component.saved()).toBe(true);
  });
  it('refreshes a409 version conflict without silently overwriting the new server policy', () => {
    const { component, api } = setup({
      save: vi.fn().mockReturnValue(throwError(() => ({ statusCode: 409 }))),
    });
    api.read.mockReturnValue(of({ ...p, enabled: false, notice_version: 4 }));
    component.enabled.set(true);
    component.save();
    expect(component.conflict()).toBe(true);
    expect(component.policy()?.notice_version).toBe(4);
    expect(component.enabled()).toBe(false);
    expect(api.save).toHaveBeenCalledTimes(1);
  });
  it('distinguishes missing policy from off and respects Arabic notice and permission controls', () => {
    const { fixture, component, api, language, allowed } = setup();
    language.set('ar');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('إشعار');
    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    api.read.mockReturnValue(throwError(() => Error('offline')));
    component.load();
    expect(component.error()).toBe(true);
    expect(component.saved()).toBe(false);
  });
});
