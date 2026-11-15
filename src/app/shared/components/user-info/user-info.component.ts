import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus products-customers `.user-info` cell: round avatar (or initials) beside
 * a two-line name/subtitle block. Project extra chips into the title row.
 */
@Component({
  selector: 'app-user-info',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="user-info d-flex align-items-center">
      @if (imageUrl(); as url) {
        <img [src]="url" alt="" />
      } @else {
        <span class="user-info__initials" aria-hidden="true">{{ initials() }}</span>
      }
      <div class="title">
        <h5 class="fw-medium mb-5" [title]="name()">
          {{ name() }}
          <ng-content />
        </h5>
        @if (subtitle()) {
          <span class="d-block muted-color" [title]="subtitle()">{{ subtitle() }}</span>
        }
      </div>
    </div>
  `,
})
export class UserInfoComponent {
  readonly name = input.required<string>();
  readonly subtitle = input('');
  readonly imageUrl = input<string | null>(null);

  readonly initials = computed(() => personInitials(this.name()));
}
