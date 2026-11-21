import { EntityReference } from '@shared/utils/entity-destinations';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';

/**
 * Tagus products-customers identity cell: round avatar (photo, or initials
 * when there is none or it fails to load) at the inline-start, beside a
 * name/subtitle block. Project extra chips into the title row.
 *
 * A thin people preset over `app-media-cell`; the `user-info` class keeps the
 * defensive RTL direction pin in `styles/_tables.scss` applying here too.
 */
@Component({
  selector: 'app-user-info',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaCellComponent],
  host: { class: 'app-user-info' },
  template: `
    <app-media-cell
      class="user-info"
      shape="circle"
      size="md"
      [name]="name()"
      [subtitle]="subtitle()"
      [imageUrl]="imageUrl()"
      [preview]="preview()"
      [reference]="reference()"
      ><ng-content
    /></app-media-cell>
  `,
})
export class UserInfoComponent {
  readonly name = input.required<string>();
  readonly preview = input(false);
  readonly reference = input<EntityReference>();
  readonly subtitle = input<string | null | undefined>('');
  readonly imageUrl = input<string | null | undefined>(null);
}
