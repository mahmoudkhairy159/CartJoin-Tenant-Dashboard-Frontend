import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/**
 * Tagus `mat-card.tagus-card` with the recent-orders / products-customers
 * header (h5 title + optional total + action row). Feature screens project
 * filters/buttons into `[entityCardActions]` and the table/form into default
 * content.
 */
@Component({
  selector: 'app-entity-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="entity-card__header">
        <h5 class="mb-0 entity-card__title">
          <span>{{ title() }}</span>
          @if (count() !== null) {
            <span class="gray-color fw-medium entity-card__count">({{ count() }})</span>
          }
        </h5>
        <div class="entity-card__actions tagus-card-header-actions">
          <ng-content select="[entityCardActions]" />
        </div>
      </mat-card-header>
      <mat-card-content>
        <ng-content />
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .entity-card__header {
      flex-wrap: wrap;
      gap: var(--appSpace2) var(--appSpace4);
    }

    .entity-card__title {
      column-gap: var(--appSpace2);
    }

    .entity-card__count {
      flex: none;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .entity-card__actions {
      display: flex;
    }

    .entity-card__actions:empty {
      display: none;
    }

    @media (max-width: 767px) {
      .entity-card__header > .entity-card__title {
        min-block-size: 0;
      }
    }
  `,
})
export class EntityCardComponent {
  readonly title = input.required<string>();
  readonly count = input<number | null>(null);
}
