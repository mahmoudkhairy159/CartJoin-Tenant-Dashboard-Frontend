import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Loading placeholder shimmer. Tagus ships no skeleton widget, so this is
 * composed purely from tokens: tints of --appMutedColor (which carries its
 * own dark value) on a 10px radius (the tagus-card radius).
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
        color-mix(in srgb, var(--appMutedColor) 12%, transparent),
        color-mix(in srgb, var(--appMutedColor) 32%, transparent),
        color-mix(in srgb, var(--appMutedColor) 12%, transparent)
      );
      background-size: 200% 100%;
      animation: app-skeleton 1.4s ease-in-out infinite;
    }

    .skeleton--circle span {
      width: 3rem;
      height: 3rem;
      border-radius: 999px;
    }

    @keyframes app-skeleton {
      to {
        background-position-x: -200%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      span {
        animation: none;
        background: color-mix(in srgb, var(--appMutedColor) 22%, transparent);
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
