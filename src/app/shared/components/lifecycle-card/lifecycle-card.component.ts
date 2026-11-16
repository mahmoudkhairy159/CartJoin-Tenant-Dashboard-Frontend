import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';

@Component({
  selector: 'app-lifecycle-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityCardComponent, RelativeDateComponent, TranslatePipe],
  template: `
    <app-entity-card [title]="'detail.lifecycle' | translate">
      <dl class="entity-detail__facts">
        @if (createdAt() !== undefined) {
          <div class="entity-detail__fact">
            <dt>{{ 'detail.createdAt' | translate }}</dt>
            <dd><app-relative-date [value]="createdAt()" /></dd>
          </div>
        }
        @if (updatedAt() !== undefined) {
          <div class="entity-detail__fact">
            <dt>{{ 'detail.updatedAt' | translate }}</dt>
            <dd><app-relative-date [value]="updatedAt()" /></dd>
          </div>
        }
        <ng-content />
      </dl>
    </app-entity-card>
  `,
})
export class LifecycleCardComponent {
  readonly createdAt = input<string | null | undefined>(undefined);
  readonly updatedAt = input<string | null | undefined>(undefined);
}
