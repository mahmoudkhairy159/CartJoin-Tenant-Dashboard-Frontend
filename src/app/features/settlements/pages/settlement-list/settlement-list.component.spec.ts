import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of } from 'rxjs';
import { ToastService } from '@core/notifications/toast.service';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { TenantVendorsApiService } from '@features/tenant-vendors/services/tenant-vendors-api.service';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { SettlementListComponent } from './settlement-list.component';
describe('Settlement generation elapsed UTC window', () => {
  const empty = {
    items: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  };
  function setup(confirmation = of(true)) {
    const api = { listSettlements: vi.fn(() => of(empty)), generateSettlement: vi.fn(() => EMPTY) },
      dialog = { open: vi.fn(() => ({ afterClosed: () => confirmation })) };
    TestBed.configureTestingModule({
      imports: [SettlementListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService({ lang: 'en' }),
        { provide: SettlementsApiService, useValue: api },
        { provide: TenantVendorsApiService, useValue: { pickerSource: () => of(empty) } },
        { provide: CurrencyLookupService, useValue: { activeCurrencies: () => of(empty) } },
        { provide: CurrencyLookup, useValue: { codeFor: () => 'EGP' } },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    const translation = TestBed.inject(TranslateService);
    translation.setTranslation('en', EN);
    translation.setTranslation('ar', AR);
    signInAsOwner();
    const fixture = TestBed.createComponent(SettlementListComponent);
    return { fixture, component: fixture.componentInstance, api, dialog, translation };
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-19T00:30:00Z'));
  });
  afterEach(() => vi.useRealTimers());
  it('defaults to the previous completed UTC month across a year boundary', () => {
    vi.setSystemTime(new Date('2027-01-01T00:30:00Z'));
    const { component } = setup();
    expect(component.generateForm.getRawValue()).toMatchObject({
      from: '2026-12-01',
      to: '2027-01-01',
    });
    expect(component.generateLatestEnd()).toBe('2027-01-01');
    expect(component.generateMinimumEnd()).toBe('2026-12-02');
    expect(component.generateMaximumStart()).toBe('2026-12-31');
  });
  it.each([
    ['2026-11-19', '2026-11-20'],
    ['2026-11-19', '2026-11-19'],
    ['2026-11-18', '2026-11-19T23:59:59'],
    ['2026-02-30', '2026-11-19'],
  ])('rejects invalid or unelapsed %s to %s before confirmation', (from, to) => {
    const { component, api, dialog } = setup();
    component.generateForm.patchValue({ vendor_id: 1, currency_id: 1, from, to });
    component.confirmGenerate();
    expect(component.generateForm.invalid).toBe(true);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.generateSettlement).not.toHaveBeenCalled();
  });
  it('sends exact half-open dates without inclusive end-of-day conversion', () => {
    const { component, api } = setup();
    component.generateForm.patchValue({
      vendor_id: 1,
      currency_id: 1,
      from: '2026-11-18',
      to: '2026-11-19',
    });
    component.confirmGenerate();
    expect(api.generateSettlement).toHaveBeenCalledWith(
      { vendor_id: 1, currency_id: 1, from: '2026-11-18', to: '2026-11-19' },
      expect.anything(),
    );
  });
  it('rechecks the frozen window after confirmation if the clock boundary changes', () => {
    const result = new Subject<boolean>();
    const { component, api } = setup(result);
    component.generateForm.patchValue({
      vendor_id: 1,
      currency_id: 1,
      from: '2026-11-18',
      to: '2026-11-19',
    });
    component.confirmGenerate();
    vi.setSystemTime(new Date('2026-11-18T23:59:00Z'));
    result.next(true);
    expect(api.generateSettlement).not.toHaveBeenCalled();
    expect(component.generateForm.hasError('elapsedWindow')).toBe(true);
    expect(component.generateLatestEnd()).toBe('2026-11-18');
  });
  it.each(['en', 'ar'] as const)('renders %s exclusive UTC end guidance', (locale) => {
    const { fixture, component, translation } = setup();
    translation.use(locale);
    component.toggleGenerate();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="settlement-window-basis"]')?.textContent,
    ).toContain(locale === 'en' ? 'end is excluded' : 'نهايتها غير مشمولة');
    expect(component.generateLatestEnd()).toBe('2026-11-19');
    expect(
      fixture.nativeElement.querySelector('[data-testid="generate-settlement"]')?.disabled,
    ).toBe(true);
  });
});
