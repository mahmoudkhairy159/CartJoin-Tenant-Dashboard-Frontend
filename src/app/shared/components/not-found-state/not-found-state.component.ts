import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';

/**
 * "Record not found" state (404 per hard rule 3): Tagus blank-page
 * composition with a search Remix icon and a secondary Tagus button.
 */
@Component({
  selector: 'app-not-found-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [InlineStateComponent],
  template: `
    <app-inline-state
      [icon]="icon()"
      [title]="title()"
      [message]="description()"
      [actionLabel]="actionLabel()"
      actionClass="gray"
      (action)="action.emit()"
    />
  `,
})
export class NotFoundStateComponent {
  readonly icon = input('ri-search-eye-line');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input<string | null>(null);
  readonly action = output<void>();
}
