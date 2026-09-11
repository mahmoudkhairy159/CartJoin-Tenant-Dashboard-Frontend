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
      <mat-card-header>
        <h5 class="mb-0">
          {{ title() }}
          @if (count() !== null) {
            <span class="gray-color fw-medium">({{ count() }})</span>
          }
        </h5>
        <div class="d-flex align-items-center tagus-card-header-actions">
          <ng-content select="[entityCardActions]" />
        </div>
      </mat-card-header>
      <mat-card-content>
        <ng-content />
      </mat-card-content>
    </mat-card>
  `,
})
export class EntityCardComponent {
  readonly title = input.required<string>();
  readonly count = input<number | null>(null);
}
