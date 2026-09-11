import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Loading placeholder shimmer. Tagus ships no skeleton widget, so this is
 * composed purely from Tagus tokens: rgba tints of --paragraphColor on a
 * 10px radius (the tagus-card radius).
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div
      class="skeleton"
      role="status"
      [attr.aria-label]="'loading.skeleton' | translate"
      [class.skeleton--circle]="shape() === 'circle'"
    >
      @for (_ of rows(); track $index) {
        <span aria-hidden="true"></span>
      }
    </div>
  `,
  styles: `
    .skeleton {
      display: grid;
      gap: 12px;
    }

    span {
      display: block;
      height: 1rem;
      border-radius: 10px;
      background: linear-gradient(
        90deg,
        rgba(171, 177, 200, 0.1),
        rgba(171, 177, 200, 0.35),
        rgba(171, 177, 200, 0.1)
      );
      background-size: 200% 100%;
      animation: app-skeleton 1.4s ease-in-out infinite;
    }

    .skeleton--circle span {
      width: 3rem;
      height: 3rem;
      border-radius: 999px;
    }

    :host-context(body.dark-theme) span {
      background: linear-gradient(
        90deg,
        rgba(130, 134, 144, 0.1),
        rgba(130, 134, 144, 0.35),
        rgba(130, 134, 144, 0.1)
      );
      background-size: 200% 100%;
    }

    @keyframes app-skeleton {
      to {
        background-position-x: -200%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      span {
        animation: none;
        background: rgba(171, 177, 200, 0.25);
      }

      :host-context(body.dark-theme) span {
        background: rgba(130, 134, 144, 0.25);
      }
    }
  `,
})
export class SkeletonComponent {
  readonly repeat = input(3);
  readonly shape = input<'line' | 'circle'>('line');

  rows(): readonly number[] {
    return Array.from({ length: this.repeat() }, (_, index) => index);
  }
}
