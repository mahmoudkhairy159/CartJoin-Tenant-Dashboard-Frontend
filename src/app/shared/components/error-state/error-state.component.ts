import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';

/**
 * Failed-load state: Tagus blank-page composition with the danger accent
 * limited to the warning icon (Tagus ships no red heading variant).
 */
@Component({
  selector: 'app-error-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [ActionButtonComponent, AlertComponent, InlineStateComponent],
  template: `
    @if (compact()) {
      <app-alert tone="warning" [title]="title()">
        <div class="error-state__refresh">
          @if (message()) {
            <span>{{ message() }}</span>
          }
          @if (retryLabel(); as label) {
            <app-action-button variant="secondary" (clicked)="retry.emit()">
              {{ label }}
            </app-action-button>
          }
        </div>
      </app-alert>
    } @else {
      <app-inline-state
        icon="ri-error-warning-line"
        tone="danger"
        [title]="title()"
        [message]="message()"
        [actionLabel]="retryLabel()"
        actionClass="gray"
        (action)="retry.emit()"
      />
    }
  `,
  styles: `
    .error-state__refresh {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace2) var(--appSpace4);
    }
  `,
})
export class ErrorStateComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  /** Use an inline warning when there is still content on screen. */
  readonly compact = input(false);
  readonly retryLabel = input<string | null>(null);
  readonly retry = output<void>();
}
