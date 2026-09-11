import { Directionality } from '@angular/cdk/bidi';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { PAGE_RELOADER } from '@core/platform/page-reloader';
import { DirectionService } from './direction.service';
import { I18nService } from './i18n.service';

describe('i18n and direction services', () => {
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        // Stubbed, or switching language would reload the test runner itself.
        { provide: PAGE_RELOADER, useValue: reload },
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

  /*
   * `Accept-Language` is applied per request, so data fetched before the switch
   * keeps the old language until it is refetched. The reload is what makes the
   * whole surface agree.
   */
  it('persists the language before reloading so the choice survives the reload', () => {
    const i18n = TestBed.inject(I18nService);

    i18n.use('ar');

    expect(reload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ui.language')).toContain('ar');
  });

  it('does not reload when the chosen language is already active', () => {
    const i18n = TestBed.inject(I18nService);

    i18n.use('en');

    expect(i18n.language()).toBe('en');
    expect(reload).not.toHaveBeenCalled();
  });
});
