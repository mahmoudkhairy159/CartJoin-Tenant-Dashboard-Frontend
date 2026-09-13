import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { I18nService } from '@core/i18n/i18n.service';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { LanguageSwitcherComponent } from './language-switcher.component';

describe('LanguageSwitcherComponent', () => {
  let fixture: ComponentFixture<LanguageSwitcherComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LanguageSwitcherComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(LanguageSwitcherComponent);
  });

  describe('inline variant', () => {
    it('marks only the active language as pressed', () => {
      TestBed.inject(I18nService).use('ar');
      fixture.detectChanges();

      const pressed = buttons().map((button) => button.getAttribute('aria-pressed'));
      expect(pressed).toEqual(['false', 'true']);
    });

    it('switches the language when an option is clicked', () => {
      const i18n = TestBed.inject(I18nService);
      i18n.use('ar');
      fixture.detectChanges();

      buttons()[0]?.click();

      expect(i18n.language()).toBe('en');
    });
  });

  describe('menu variant', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('variant', 'menu');
      TestBed.inject(I18nService).use('ar');
      fixture.detectChanges();
      trigger().click();
      fixture.detectChanges();
    });

    /**
     * The overlay stylesheet keys the selected row — accent, tint and the
     * revealed check — off `aria-current`, so this is a styling contract as
     * well as an accessibility one.
     */
    it('marks the active language with aria-current and no other', () => {
      const current = menuButtons().map((button) => button.getAttribute('aria-current'));
      expect(current).toEqual([null, 'true']);
    });

    it('renders the check in every row so the selection cannot shift the layout', () => {
      const checks = menuButtons().map((button) => button.querySelector('i.ri-check-line'));
      expect(checks.every((check) => check !== null)).toBe(true);
    });

    it('gives each endonym its own lang and dir rather than the page direction', () => {
      const labels = menuButtons().map((button) => button.querySelector('bdi'));
      expect(labels.map((label) => label?.getAttribute('lang'))).toEqual(['en', 'ar']);
      expect(labels.map((label) => label?.getAttribute('dir'))).toEqual(['ltr', 'rtl']);
    });

    it('switches the language from the menu', () => {
      menuButtons()[0]?.click();

      expect(TestBed.inject(I18nService).language()).toBe('en');
    });

    /**
     * The stub echoes keys, so this pins the key and that it is the
     * parameterised one; the catalogue reads "Language: العربية".
     */
    it('names the active language in the trigger label', () => {
      expect(trigger().getAttribute('aria-label')).toBe('nav.languageWithCurrent');
    });
  });

  function buttons(): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.language-switcher button'),
    );
  }

  function trigger(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector(
      'button[mat-icon-button]',
    ) as HTMLButtonElement;
  }

  function menuButtons(): HTMLButtonElement[] {
    return Array.from(
      document.querySelectorAll<HTMLButtonElement>('.language-menu-dropdown ul li button'),
    );
  }
});
