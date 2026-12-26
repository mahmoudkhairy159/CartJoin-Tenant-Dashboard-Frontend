import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import type { OperationsSummary } from './operations.models';

@Component({
  selector: 'app-operations-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, LoadingBlockComponent, TranslatePipe],
  templateUrl: './operations-summary.component.html',
  styleUrl: './operations-summary.component.scss',
})
export class OperationsSummaryComponent {
  readonly summary = input.required<OperationsSummary | null>();
  readonly settled = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly viewQueues = output<void>();

  readonly metrics = computed(() => {
    const cases = this.summary()?.cases;
    return [
      { label: 'operations.open', count: cases ? cases.open + cases.response_received : null },
      { label: 'operations.warnings', count: cases?.warning },
      { label: 'operations.overdueCases', count: cases?.overdue },
    ];
  });
}
