import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';

/**
 * Empty-list / no-result placeholder composed from Tagus primitives: a
 * Remix icon, an `h5` heading, a `.muted-color` paragraph, and a Tagus
 * primary button (blank-page typography, no invented illustration).
 */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [InlineStateComponent],
  template: `
    <app-inline-state
      [icon]="icon()"
      [title]="title()"
      [message]="description()"
      [actionLabel]="actionLabel()"
      (action)="action.emit()"
    />
  `,
})
export class EmptyStateComponent {
  readonly icon = input('ri-inbox-line');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input<string | null>(null);
  readonly action = output<void>();
}
