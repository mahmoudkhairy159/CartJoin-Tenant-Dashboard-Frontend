import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { LanguageSwitcherComponent } from './language-switcher.component';

describe('LanguageSwitcherComponent', () => {
  let fixture: ComponentFixture<LanguageSwitcherComponent>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LanguageSwitcherComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(LanguageSwitcherComponent);
  });

  describe('segmented variant', () => {
    it('marks only the active language as pressed', () => {
      TestBed.inject(I18nService).use('ar');
      fixture.detectChanges();

      const pressed = segments().map((button) => button.getAttribute('aria-pressed'));
      expect(pressed).toEqual(['false', 'true']);
    });

    it('switches the language when an option is clicked', () => {
      const i18n = TestBed.inject(I18nService);
      i18n.use('ar');
      fixture.detectChanges();

      segments()[0]?.click();

      expect(i18n.language()).toBe('en');
    });

    it('labels each option with its endonym in its own lang and dir', () => {
      fixture.detectChanges();

      expect(segments().map((button) => button.textContent?.trim())).toEqual([
        'English',
        'العربية',
      ]);
      expect(segments().map((button) => button.getAttribute('lang'))).toEqual(['en', 'ar']);
      expect(segments().map((button) => button.getAttribute('dir'))).toEqual(['ltr', 'rtl']);
    });

    it('shows a busy state while the switch is in flight', () => {
      const catalogue = holdCatalogue();
      fixture.detectChanges();

      segments()[1]?.click();
      fixture.detectChanges();

      const group = host().querySelector('[data-testid="language-segmented"]');
      expect(group?.getAttribute('aria-busy')).toBe('true');
      expect(segments().map((button) => button.getAttribute('aria-pressed'))).toEqual([
        'false',
        'true',
      ]);
      catalogue.next({});
    });
  });

  describe('toggle variant', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('variant', 'toggle');
    });

    it('names the target language in its own script while English is active', () => {
      fixture.detectChanges();

      const label = toggle().querySelector('.lang-toggle__label');
      expect(toggle().querySelector('i.ri-global-line')).not.toBeNull();
      expect(label?.getAttribute('lang')).toBe('ar');
      expect(label?.getAttribute('dir')).toBe('rtl');
      expect(toggle().querySelector('.lang-toggle__full')?.textContent).toBe('العربية');
      expect(toggle().querySelector('.lang-toggle__short')?.textContent).toBe('ع');
      expect(toggle().getAttribute('aria-label')).toBe('nav.switchToArabic');
    });

    it('offers English while Arabic is active', () => {
      TestBed.inject(I18nService).use('ar');
      fixture.detectChanges();

      const label = toggle().querySelector('.lang-toggle__label');
      expect(label?.getAttribute('lang')).toBe('en');
      expect(toggle().querySelector('.lang-toggle__full')?.textContent).toBe('English');
      expect(toggle().querySelector('.lang-toggle__short')?.textContent).toBe('EN');
      expect(toggle().getAttribute('aria-label')).toBe('nav.switchToEnglish');
    });

    it('switches to the other language in one click', () => {
      const i18n = TestBed.inject(I18nService);
      fixture.detectChanges();

      toggle().click();
      expect(i18n.language()).toBe('ar');

      fixture.detectChanges();
      toggle().click();
      expect(i18n.language()).toBe('en');
    });

    it('is busy while switching and ignores repeat clicks', () => {
      const i18n = TestBed.inject(I18nService);
      const catalogue = holdCatalogue();
      fixture.detectChanges();

      toggle().click();
      fixture.detectChanges();
      expect(toggle().getAttribute('aria-busy')).toBe('true');
      expect(toggle().classList).toContain('is-busy');

      toggle().click();
      expect(i18n.pendingLanguage()).toBe('ar');

      catalogue.next({});
      expect(i18n.language()).toBe('ar');
    });
  });

  /** Makes the next catalogue load wait until the test resolves it. */
  function holdCatalogue(): Subject<object> {
    const catalogue = new Subject<object>();
    const translate = TestBed.inject(TranslateService) as unknown as {
      use: (language: string) => unknown;
    };
    translate.use = (language: string) => (language === 'en' ? of({}) : catalogue);
    return catalogue;
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function segments(): HTMLButtonElement[] {
    return Array.from(host().querySelectorAll('.language-switcher button'));
  }

  function toggle(): HTMLButtonElement {
    return host().querySelector('button[data-testid="language-toggle"]') as HTMLButtonElement;
  }
});
