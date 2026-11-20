import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';

type LoadingLayout = 'text' | 'table' | 'form' | 'detail' | 'cards' | 'chart';

@Component({
  selector: 'app-loading-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent],
  template: `
    <div class="app-loading-block" aria-busy="true">
      @switch (layout()) {
        @case ('table') {
          <cj-skeleton
            kind="table-row"
            [label]="label()"
            [repeat]="repeat()"
            [columns]="columnCount()"
          />
        }
        @case ('form') {
          <cj-skeleton kind="form" [label]="label()" [repeat]="repeat()" [columns]="columnCount()" />
        }
        @case ('detail') {
          <div class="detail-heading">
            <cj-skeleton kind="avatar" />
            <cj-skeleton [repeat]="2" [label]="label()" />
          </div>
          <cj-skeleton kind="card" />
        }
        @case ('cards') {
          <div class="cards">
            @for (_ of cardSlots; track $index) {
              <cj-skeleton kind="card" [label]="$first ? label() : null" />
            }
          </div>
        }
        @case ('chart') {
          <cj-skeleton kind="chart" [label]="label()" />
        }
        @default {
          <cj-skeleton [repeat]="repeat()" [label]="label()" />
        }
      }
    </div>
  `,
  styles: `
    .detail-heading {
      display: grid;
      grid-template-columns: auto minmax(0, 18rem);
      align-items: center;
      gap: 1rem;
      margin-block-end: 1rem;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
      gap: 0.875rem;
    }
  `,
})
export class LoadingBlockComponent {
  readonly label = input.required<string>();
  readonly repeat = input(5);
  readonly layout = input<LoadingLayout>('text');
  readonly columnCount = input(4);
  protected readonly cardSlots = [0, 1, 2];
}
