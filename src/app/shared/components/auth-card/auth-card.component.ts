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
  selector: 'app-auth-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tagus-form">
      <!--
        Tagus sets its logo beside the heading with img/logo-icon.png. That is
        licensed demo media, so the mark is built from theme tokens instead: the
        hera-blue rounded tile the template uses for stat/feature icons.
      -->
      <div class="auth-card__brand">
        <span class="auth-card__mark" aria-hidden="true">
          <i class="ri-shield-star-line"></i>
        </span>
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
      padding: 35px;
      background-color: var(--whiteColor);
      border-radius: 15px;
      box-shadow: var(--appCardShadow);
    }

    .auth-card__brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-block-end: 28px;
    }

    .auth-card__mark {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background-color: var(--heraBlueColor);
      color: var(--whiteColor);

      i {
        font-size: 24px;
        line-height: 1;
      }
    }

    .auth-card__wordmark {
      color: var(--blackColor);
      font-family: var(--headingFontFamily);
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.01em;
    }

    /* Ported from Tagus login.component.scss (.tagus-form .title). */
    .title {
      margin-bottom: 28px;

      h2 {
        font-size: 26px;
      }

      p {
        margin-block: 8px 0;
        font-size: 15px;
        line-height: 1.6;
      }
    }

    :host-context(body.dark-theme) {
      .tagus-form {
        background-color: var(--appSurfaceColor);
      }

      .auth-card__wordmark {
        color: var(--whiteColor);
      }
    }

    @media (max-width: 767px) {
      .tagus-form {
        padding: 25px 20px;
      }

      .auth-card__brand {
        margin-block-end: 22px;
      }

      .title {
        margin-bottom: 20px;

        h2 {
          font-size: 21px;
        }

        p {
          font-size: 14px;
        }
      }
    }
  `,
})
export class AuthCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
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
