import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';

export interface InfoCardRow {
  label: string;
  value: string | number;
  format?: 'reference' | 'date' | 'money';
}

/**
 * Titled Tagus personal-info card. Plain rows are data-driven; links, chips,
 * dates and direction-isolated values remain semantic projected rows.
 */
@Component({
  selector: 'app-info-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityCardComponent],
  template: `
    <app-entity-card [title]="title()">
      <dl class="tagus-dl app-info-card__rows">
        @for (row of rows(); track $index) {
          <div>
            <dt class="fw-medium">{{ row.label }}</dt>
            <dd
              class="gray-color"
              [class.app-reference-ellipsis]="row.format === 'reference'"
              [class.app-detail-date]="row.format === 'date'"
              [class.app-money]="row.format === 'money'"
              [attr.title]="row.format === 'reference' || row.format === 'date' ? row.value : null"
            >
              {{ row.value }}
            </dd>
          </div>
        }
        <ng-content select="[infoCardRow]" />
      </dl>
      <ng-content />
    </app-entity-card>
  `,
})
export class InfoCardComponent {
  readonly title = input.required<string>();
  readonly rows = input<readonly InfoCardRow[]>([]);
}
