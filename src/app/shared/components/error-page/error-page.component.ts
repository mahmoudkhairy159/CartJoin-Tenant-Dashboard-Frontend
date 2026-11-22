import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';

/**
 * 404/403 chrome ported from Tagus `common/not-found` hosted in
 * `common/internal-error`'s `d-table` centering. Remix icons stand in for
 * the licensed demo gif.
 *
 * Inside the dashboard shell the page sits between the header and footer, so
 * it takes only the height its content needs. Only when it is the whole
 * document (`fullscreen`) does it claim the viewport and centre vertically.
 */
@Component({
  selector: 'app-error-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent],
  template: `
    <section
      class="error-page"
      [class.error-page--fullscreen]="fullscreen()"
      [attr.role]="fullscreen() ? 'main' : null"
      [attr.aria-label]="fullscreen() ? null : title()"
    >
      <i [class]="icon() + ' error-page__icon'" aria-hidden="true"></i>
      @if (fullscreen()) {
        <h1>{{ title() }}</h1>
      }
      <p>{{ message() }}</p>
      <app-action-button variant="primary" [routerLink]="actionLink()">
        {{ actionLabel() }}
      </app-action-button>
    </section>
  `,
  styles: `
    .error-page {
      display: grid;
      justify-items: center;
      align-content: center;
      gap: var(--appSpace3);
      padding: var(--appSpace8) var(--appSpace4);
      text-align: center;
    }

    .error-page--fullscreen {
      min-block-size: 100dvh;
    }

    h1,
    p {
      margin: 0;
    }

    h1 {
      font-size: var(--appTextTitle);
      color: var(--appHeadingColor);
    }

    p {
      max-inline-size: 50ch;
      color: var(--appMutedTextColor);
    }

    .error-page__icon {
      font-size: var(--appTextTitle);
      line-height: 1;
      color: var(--appMutedTextColor);
    }
  `,
})
export class ErrorPageComponent {
  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly actionLabel = input.required<string>();
  readonly actionLink = input('/dashboard');
  /** Claim the full viewport; false when hosted inside the dashboard shell. */
  readonly fullscreen = input(false);
}
