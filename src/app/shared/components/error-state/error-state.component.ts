import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';

/**
 * Failed-load state: Tagus blank-page composition with the danger accent
 * limited to the warning icon (Tagus ships no red heading variant).
 */
@Component({
  selector: 'app-error-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [InlineStateComponent],
  template: `
    <app-inline-state
      icon="ri-error-warning-line"
      tone="danger"
      [title]="title()"
      [message]="message()"
      [actionLabel]="retryLabel()"
      actionClass="gray"
      (action)="retry.emit()"
    />
  `,
})
export class ErrorStateComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly retryLabel = input<string | null>(null);
  readonly retry = output<void>();
}
