import { Directionality } from '@angular/cdk/bidi';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { DirectionService } from './direction.service';
import { I18nService } from './i18n.service';

describe('i18n and direction services', () => {

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: {
            addLangs: vi.fn(),
            setFallbackLang: vi.fn(() => of({})),
            use: vi.fn(() => of({})),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });
  });

  it('derives RTL direction from Arabic language', () => {
    const i18n = TestBed.inject(I18nService);
    const direction = TestBed.inject(DirectionService);

    i18n.use('ar');

    expect(direction.direction()).toBe('rtl');
    expect(document.documentElement.dir).toBe('rtl');
  });

  /*
   * CDK overlays render outside the app root and read `Directionality` rather
   * than the document, so menus and dialogs stayed LTR while the rest of the
   * shell flipped — their logical padding resolved to the wrong side.
   */
  it('flips CDK overlays with the language, not just the document', () => {
    const i18n = TestBed.inject(I18nService);
    const directionality = TestBed.inject(Directionality);
    const emitted: string[] = [];
    directionality.change.subscribe((value) => emitted.push(value));

    i18n.use('ar');
    expect(directionality.valueSignal()).toBe('rtl');

    i18n.use('en');
    expect(directionality.valueSignal()).toBe('ltr');
    expect(emitted).toEqual(['rtl', 'ltr']);
  });

  it('refreshes localized lists once per language change and persists the preference', () => {
    const i18n = TestBed.inject(I18nService);
    const refresh = vi.fn();
    const unsubscribe = onDashboardLanguageChange(refresh);
    i18n.use('ar');
    i18n.use('ar');
    unsubscribe();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ui.language')).toContain('ar');
  });

});
