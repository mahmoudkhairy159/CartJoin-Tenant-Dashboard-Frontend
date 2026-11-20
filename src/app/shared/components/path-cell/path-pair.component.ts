import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { PathCellComponent } from './path-cell.component';

/**
 * A `from → to` path pair whose separator flips **logically**.
 *
 * Nothing here is positioned physically:
 *
 * - the row is a plain `flex-direction: row`, which follows `dir`, so in Arabic
 *   `from` sits on the right and `to` on the left without a second rule;
 * - the arrow is `ri-arrow-right-line`, whose glyph is already remapped to the
 *   left-pointing codepoint under `[dir='rtl']` by `styles/_rtl.scss:5-7`.
 *
 * Each path is still individually LTR-isolated by `app-path-cell`, so the
 * *paths* never reorder even though the *pair* does — which is the correct
 * reading in both directions: "this path became that path".
 */
@Component({
  selector: 'app-path-pair',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PathCellComponent],
  template: `
    <span class="app-path-pair">
      <app-path-cell class="app-path-pair__from" [value]="from()" [emptyLabel]="emptyLabel()" />
      <i class="ri-arrow-right-line app-path-pair__arrow" aria-hidden="true"></i>
      <app-path-cell class="app-path-pair__to" [value]="to()" [emptyLabel]="emptyLabel()" />
    </span>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .app-path-pair {
      display: flex;
      align-items: center;
      column-gap: 8px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .app-path-pair__arrow {
      flex: 0 0 auto;
      font-size: var(--cj-text-md);
      line-height: 1;
      color: var(--paragraphColor);
    }

    .app-path-pair__from,
    .app-path-pair__to {
      min-width: 0;
    }
  `,
})
export class PathPairComponent {
  readonly from = input<string | null | undefined>(null);
  readonly to = input<string | null | undefined>(null);
  readonly emptyLabel = input('—');
}
