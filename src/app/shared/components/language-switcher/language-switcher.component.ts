import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';

import { APP_LANGUAGES, AppLanguage, I18nService } from '@core/i18n/i18n.service';

/**
 * Shared so it can appear on the auth pages as well as the dashboard header.
 * Without it on the auth layout an Arabic-preferring administrator has no way
 * to switch language until after signing in.
 *
 * The header variant follows Tagus's `.language-menu-dropdown` (a menu opened
 * from a header button); the auth layout has room for the choices inline, so
 * `variant` picks between the two presentations.
 *
 * Tagus keys its language menu on flag images. Those are demo assets we cannot
 * commit, and a flag is a country rather than a language, so this uses a globe
 * icon with the language endonym instead — the active language is marked with
 * a check in the slot the flag occupies in Tagus.
 */
@Component({
  selector: 'app-language-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatButtonModule, MatMenuModule, TranslatePipe],
  template: `
    @if (variant() === 'menu') {
      <button
        type="button"
        mat-icon-button
        class="btn p-0 border-none rounded-circle position-relative"
        [matMenuTriggerFor]="languageMenu"
        [attr.aria-label]="
          'nav.languageWithCurrent' | translate: { language: (label(i18n.language()) | translate) }
        "
        data-testid="language-trigger"
      >
        <i class="ri-global-line" aria-hidden="true"></i>
      </button>

      <mat-menu #languageMenu="matMenu" class="language-menu-dropdown" xPosition="after">
        <ul class="m-0">
          @for (language of languages; track language) {
            <li>
              <button
                type="button"
                class="border-none"
                [attr.aria-current]="i18n.language() === language ? 'true' : null"
                (click)="i18n.use(language)"
              >
                <i class="ri-check-line" aria-hidden="true"></i>
                <!-- Each endonym is written in its own script, so it carries its
                     own lang and dir rather than inheriting the page's. -->
                <bdi [attr.lang]="language" [attr.dir]="language === 'ar' ? 'rtl' : 'ltr'">
                  {{ label(language) | translate }}
                </bdi>
              </button>
            </li>
          }
        </ul>
      </mat-menu>
    } @else {
      <div class="language-switcher" role="group" [attr.aria-label]="'nav.language' | translate">
        @for (language of languages; track language) {
          <button
            type="button"
            [class.is-active]="i18n.language() === language"
            [attr.aria-pressed]="i18n.language() === language"
            [attr.lang]="language"
            (click)="i18n.use(language)"
          >
            {{ label(language) | translate }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    /* The menu variant renders in the CDK overlay, outside this component's
       DOM, so its rules cannot live here — emulated encapsulation would scope
       them to a panel element this component does not own. They are in
       styles/_overlays.scss. */

    /* One segmented control rather than two loose outlined chips: the choices
       are mutually exclusive, so they read better as segments of a single
       track with the active one filled. */
    .language-switcher {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      background-color: var(--appMutedFillColor);
      border-radius: 8px;
    }

    .language-switcher button {
      padding: 5px 16px;
      color: var(--paragraphColor);
      background: transparent;
      border: none;
      border-radius: 8px;
      font-size: var(--cj-text-md);
      font-weight: 500;
      cursor: pointer;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .language-switcher button:hover:not(.is-active) {
      color: var(--blackColor);
    }

    .language-switcher .is-active {
      color: var(--heraBlueColor);
      background-color: var(--appSurfaceColor);
      font-weight: 500;
      box-shadow: var(--appCardShadow);
    }

    :host-context(body.dark-theme) {
      .language-switcher {
        background-color: var(--appElevatedSurfaceColor);
      }

      .language-switcher button {
        color: var(--appTextColor);
      }

      .language-switcher button:hover:not(.is-active) {
        color: var(--appHeadingColor);
      }

      .language-switcher .is-active {
        color: var(--appHeadingColor);
        background-color: var(--heraBlueColor);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .language-switcher button {
        transition: none;
      }
    }
  `,
})
export class LanguageSwitcherComponent {
  readonly i18n = inject(I18nService);
  readonly languages = APP_LANGUAGES;

  readonly variant = input<'menu' | 'inline'>('inline');

  label(language: AppLanguage): string {
    return language === 'ar' ? 'appearance.languageArabic' : 'appearance.languageEnglish';
  }
}
