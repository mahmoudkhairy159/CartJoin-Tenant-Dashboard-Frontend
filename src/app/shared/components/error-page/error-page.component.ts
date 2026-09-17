import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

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
  imports: [MatButtonModule, RouterLink],
  template: `
    <main class="d-table w-100 pt-50 pb-50" [class.h-100vh]="fullscreen()">
      <div class="d-table-cell">
        <div class="not-found text-center">
          <i [class]="icon() + ' display-1 gray-color'" aria-hidden="true"></i>
          <h4 class="mb-15">{{ title() }}</h4>
          <p class="ms-auto me-auto">{{ message() }}</p>
          <a mat-raised-button class="tagus mt-8 app-pressable" [routerLink]="actionLink()">
            {{ actionLabel() }}
          </a>
        </div>
      </div>
    </main>
  `,
  styles: `
    .not-found {
      padding-block: 100px;
    }

    .not-found p {
      max-width: 540px;
    }

    .not-found i {
      line-height: 1;
    }

    @media (max-width: 767px) {
      .not-found {
        padding-block: 50px;
      }

      .not-found p {
        max-width: 100%;
      }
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
