import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';

import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';

/** List/form loading placeholder: Tagus muted status copy plus token skeleton. */
@Component({
  selector: 'app-loading-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [SkeletonComponent],
  template: `
    <div class="app-loading-block" role="status">
      <cj-page-loader aria-hidden="true"></cj-page-loader>
      <p class="muted-color mb-15 text-center">{{ label() }}</p>
      <app-skeleton [repeat]="repeat()" />
    </div>
  `,
})
export class LoadingBlockComponent {
  readonly label = input.required<string>();
  readonly repeat = input(5);
}
