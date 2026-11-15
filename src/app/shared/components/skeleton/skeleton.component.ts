import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Loading placeholder shimmer. Tagus ships no skeleton widget, so this is
 * composed from the neutral surface ramp, with a small radius for lines.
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
      border-radius: var(--appRadiusBadge);
      background: linear-gradient(
        90deg,
        var(--appMutedSurfaceColor),
        var(--appBorderColor),
        var(--appMutedSurfaceColor)
      );
      background-size: 200% 100%;
      animation: app-skeleton 1.4s var(--app-motion-ease) infinite;
    }

    .skeleton--circle span {
      width: 3rem;
      height: 3rem;
      border-radius: 50%;
    }

    @keyframes app-skeleton {
      to {
        background-position-x: -200%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      span {
        animation: none;
        background: var(--appMutedFillColor);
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
