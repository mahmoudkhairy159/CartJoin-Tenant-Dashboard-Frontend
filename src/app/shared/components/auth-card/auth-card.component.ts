import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';

/**
 * The shared chrome for every authentication screen, ported from Tagus's
 * `authentication/login` template: the centered `.tagus-form` column whose
 * `.title` block carries the heading and a muted subtitle, followed by the
 * projected form.
 *
 * Tagus decorates the title with `img/logo-icon.png` and social-login demo
 * buttons; both are licensed demo media and are deliberately not ported.
 * Centering is owned by the auth layout.
 */
@Component({
  imports: [AppImageComponent],
  selector: 'app-auth-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tagus-form" [class.auth-card--sign-in-size]="reserveSignInSpace()">
      <div class="auth-card__brand">
        <img appImage loading="eager" class="auth-card__mark" src="cartjoin-mark.svg" width="44" height="44" alt="" />
        <span class="auth-card__wordmark">{{ brand() }}</span>
      </div>

      <div class="title">
        <!-- Focus lands here on mount: every auth screen is a fresh route, so
             moving focus to the new heading announces the step change instead
             of leaving screen-reader attention on the previous screen's
             submit button. -->
        <h2 class="mb-0" tabindex="-1" #heading>{{ title() }}</h2>
        @if (subtitle()) {
          <p class="muted-color">{{ subtitle() }}</p>
        }
      </div>

      <ng-content />
    </div>
  `,
  styles: `
    /* One elevated surface for the whole form. Tagus's demo leaves the heading
       and submit button on the bare page with only the inputs on white, which
       reads as an unfinished fragment on a wide viewport; the card tokens
       (radius/shadow/dark surface) are the template's own. */
    .tagus-form {
      padding: var(--appSpace8);
      background-color: var(--appSurfaceColor);
      border-radius: var(--appRadiusCard);
      box-shadow: var(--appCardShadow);
    }

    /* Keep the card and language switcher stable when sign-out returns to sign-in. */
    .auth-card--sign-in-size {
      min-block-size: 31rem;
    }

    .auth-card__brand {
      display: flex;
      align-items: center;
      gap: var(--appSpace3);
      margin-block-end: var(--appSpace6);
    }

    .auth-card__mark {
      flex-shrink: 0;
    }

    .auth-card__wordmark {
      color: var(--blackColor);
      font-family: var(--appFontDisplay);
      font-size: var(--cj-text-base);
      font-weight: 500;
      letter-spacing: 0;
    }

    /* Ported from Tagus login.component.scss (.tagus-form .title). */
    .title {
      margin-block-end: var(--appSpace6);

      h2 {
        font-size: var(--cj-text-2xl);
      }

      p {
        margin-block: var(--appSpace2) 0;
        font-size: var(--cj-text-md);
        line-height: 1.6;
      }
    }

    :host-context(body.dark-theme) {
      .tagus-form {
        background-color: var(--appSurfaceColor);
      }

      .auth-card__wordmark {
        color: var(--appHeadingColor);
      }
    }

    @media (max-width: 767px) {
      .auth-card--sign-in-size {
        min-block-size: 28rem;
      }

      .tagus-form {
        padding: var(--appSpace6) var(--appSpace5);
      }

      .auth-card__brand {
        margin-block-end: var(--appSpace5);
      }

      .title {
        margin-block-end: var(--appSpace5);

        h2 {
          font-size: var(--cj-text-xl);
        }

        p {
          font-size: var(--cj-text-md);
        }
      }
    }
  `,
})
export class AuthCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly reserveSignInSpace = input(false);
  private readonly i18n = inject(I18nService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly brand = computed(() => {
    this.i18n.catalogueVersion();
    return this.i18n.instant('app.title');
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }
}
