import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { I18nService } from '@core/i18n/i18n.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';

/**
 * Dedicated host for the Tagus `blank-page` surfaces (plan §8.2): no sidebar,
 * header or footer — the shell is hidden by routing rather than by
 * Tagus's `router.url` check. The auth screens themselves render Tagus's
 * centered `.tagus-form` card (`h-100vh pt-50 pb-50` + `d-table` pattern).
 */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterOutlet, LanguageSwitcherComponent],
  template: `
    <main class="auth-layout">
      <div class="auth-layout__content">
        <div
          class="auth-layout__page"
          [class.is-lang-switching]="i18n.switching()"
          [attr.aria-busy]="i18n.switching() ? 'true' : null"
          [attr.inert]="i18n.switching() ? '' : null"
        >
          <router-outlet />
        </div>

        <footer class="auth-layout__footer">
          <app-language-switcher />
        </footer>
      </div>
    </main>
  `,
  styles: `
    /* Language switch in flight: the form dims, the switcher below stays live. */
    .auth-layout__page {
      transition: opacity var(--cj-duration-fast) ease;
    }

    .auth-layout__page.is-lang-switching {
      opacity: 0.5;
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      .auth-layout__page {
        transition: none;
      }
    }

    /* Keep the form anchored as recovery steps grow, and let tall forms scroll. */
    .auth-layout {
      display: flex;
      justify-content: center;
      min-height: 100dvh;
      padding: var(--appSpace8) var(--appSpace5);
    }

    .auth-layout__content {
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto;
      inline-size: min(100%, 28rem);
    }

    .auth-layout__page {
      padding-block-start: clamp(0px, calc((100dvh - 44rem) / 2), 7rem);
    }

    /* Outside the card: a page-level preference, not part of signing in. */
    .auth-layout__footer {
      display: flex;
      justify-content: center;
      margin-block-start: var(--appSpace6);
    }
  `,
})
export class AuthLayoutComponent {
  readonly i18n = inject(I18nService);
}
