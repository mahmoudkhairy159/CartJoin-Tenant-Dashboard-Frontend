import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonComponent as CoreSkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import { TranslatePipe } from '@ngx-translate/core';

/** Local selector retained for consumers with a translated loading status. */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, CoreSkeletonComponent],
  template: `
    <cj-skeleton
      [kind]="shape() === 'circle' ? 'avatar' : 'text'"
      [repeat]="repeat()"
      [label]="'loading.skeleton' | translate"
    />
  `,
})
export class SkeletonComponent {
  readonly repeat = input(3);
  readonly shape = input<'line' | 'circle'>('line');
}
