import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import {
  APP_LANGUAGES,
  AppLanguage,
  I18nService,
  directionForLanguage,
} from '@core/i18n/i18n.service';

/** Each language's name in its own script — never translated. */
const ENDONYMS: Record<AppLanguage, { full: string; short: string }> = {
  en: { full: 'English', short: 'EN' },
  ar: { full: 'العربية', short: 'ع' },
};

/**
 * The one language control, shared by the dashboard header and the auth pages.
 *
 * - `toggle` (header): a ghost button naming the language it switches TO, in
 *   that language's own script ("العربية" while English is active, "English"
 *   while Arabic is). Two languages make a menu an extra click for nothing.
 *   Below the md breakpoint the label shortens to "ع" / "EN".
 * - `segmented` (auth pages): both choices side by side, the active one
 *   raised, since there is room and no header to hold the toggle.
 *
 * Both show a busy state while `I18nService.switching()` — from the click
 * until the new catalogue and the refetched data have arrived.
 */
@Component({
  selector: 'app-language-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (variant() === 'toggle') {
      <button
        type="button"
        class="lang-toggle"
        data-testid="language-toggle"
        [class.is-busy]="i18n.switching()"
        [attr.aria-busy]="i18n.switching() ? 'true' : null"
        [attr.aria-label]="
          (target() === 'ar' ? 'nav.switchToArabic' : 'nav.switchToEnglish') | translate
        "
        (click)="i18n.use(target())"
      >
        <i class="ri-global-line" aria-hidden="true"></i>
        <!-- The label is in the target language's script, so it carries its
             own lang and dir rather than inheriting the page's. -->
        <span class="lang-toggle__label" [attr.lang]="target()" [attr.dir]="targetDir()">
          <span class="lang-toggle__full">{{ endonym().full }}</span>
          <span class="lang-toggle__short" aria-hidden="true">{{ endonym().short }}</span>
        </span>
      </button>
    } @else {
      <div
        class="language-switcher"
        role="group"
        data-testid="language-segmented"
        [class.is-busy]="i18n.switching()"
        [attr.aria-busy]="i18n.switching() ? 'true' : null"
        [attr.aria-label]="'nav.language' | translate"
      >
        @for (language of languages; track language) {
          <button
            type="button"
            [class.is-active]="active() === language"
            [attr.aria-pressed]="active() === language"
            [attr.lang]="language"
            [attr.dir]="dirFor(language)"
            (click)="i18n.use(language)"
          >
            {{ endonyms[language].full }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    /* Ghost button: 40px visual control, 44px hit area via ::before. */
    .lang-toggle {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--cj-space-2);
      box-sizing: border-box;
      block-size: var(--cj-size-control);
      min-inline-size: var(--cj-size-control);
      padding-block: 0;
      padding-inline: var(--cj-space-3);
      margin: 0;
      color: var(--appTextColor);
      background: transparent;
      border: 0;
      border-radius: var(--appRadiusControl);
      font: inherit;
      font-size: var(--cj-text-md);
      font-weight: 500;
      line-height: 1;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color var(--cj-duration-fast) var(--cj-ease-out),
        color var(--cj-duration-fast) var(--cj-ease-out),
        opacity var(--cj-duration-fast) var(--cj-ease-out),
        transform var(--cj-duration-fast) var(--cj-ease-out);
    }

    .lang-toggle::before {
      content: '';
      position: absolute;
      inset: calc((var(--cj-size-control) - var(--cj-size-touch)) / 2);
    }

    .lang-toggle:hover {
      color: var(--appHeadingColor);
      background-color: var(--appHoverSurfaceColor);
    }

    .lang-toggle:active {
      transform: scale(0.98);
    }

    .lang-toggle:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: 2px;
    }

    .lang-toggle i {
      font-size: 20px;
      line-height: 1;
    }

    .lang-toggle__short {
      display: none;
    }

    /* Below md (768px): icon + short native label. */
    @media (max-width: 767.98px) {
      .lang-toggle {
        padding-inline: var(--cj-space-2);
      }

      .lang-toggle__full {
        display: none;
      }

      .lang-toggle__short {
        display: inline;
      }
    }

    /* Segmented control (auth pages). */
    .language-switcher {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      background-color: var(--appMutedFillColor);
      border-radius: var(--appRadiusControl);
      transition: opacity var(--cj-duration-fast) var(--cj-ease-out);
    }

    .language-switcher button {
      min-block-size: 34px;
      padding: 0 var(--cj-space-4);
      color: var(--appTextColor);
      background: transparent;
      border: none;
      border-radius: calc(var(--appRadiusControl) - 2px);
      font: inherit;
      font-size: var(--cj-text-md);
      font-weight: 500;
      cursor: pointer;
      transition:
        color var(--cj-duration-fast) var(--cj-ease-out),
        background-color var(--cj-duration-fast) var(--cj-ease-out),
        box-shadow var(--cj-duration-fast) var(--cj-ease-out);
    }

    .language-switcher button:hover:not(.is-active) {
      color: var(--appHeadingColor);
    }

    .language-switcher button:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: 2px;
    }

    .language-switcher .is-active {
      color: var(--appHeadingColor);
      background-color: var(--appRaisedSurfaceColor);
      box-shadow: var(--appCardShadow);
    }

    :host-context(body.dark-theme) .language-switcher {
      background-color: var(--appElevatedSurfaceColor);
    }

    /* Busy: the switch is in flight; further clicks are absorbed by the service. */
    .lang-toggle.is-busy,
    .language-switcher.is-busy {
      opacity: 0.6;
      cursor: progress;
    }

    .language-switcher.is-busy button {
      cursor: progress;
    }

    @media (prefers-reduced-motion: reduce) {
      .lang-toggle,
      .language-switcher,
      .language-switcher button {
        transition: none;
      }

      .lang-toggle:active {
        transform: none;
      }
    }
  `,
})
export class LanguageSwitcherComponent {
  readonly i18n = inject(I18nService);
  readonly languages = APP_LANGUAGES;
  readonly endonyms = ENDONYMS;

  readonly variant = input<'toggle' | 'segmented'>('segmented');

  /** What the control shows as selected: the pending language once chosen. */
  readonly active = computed(() => this.i18n.pendingLanguage() ?? this.i18n.language());
  /** The language the toggle switches to. */
  readonly target = computed<AppLanguage>(() => (this.i18n.language() === 'ar' ? 'en' : 'ar'));
  readonly targetDir = computed(() => directionForLanguage(this.target()));
  readonly endonym = computed(() => ENDONYMS[this.target()]);

  dirFor(language: AppLanguage): 'ltr' | 'rtl' {
    return directionForLanguage(language);
  }
}
