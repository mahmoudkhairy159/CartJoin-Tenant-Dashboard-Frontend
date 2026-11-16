import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/**
 * Shared Tagus blank-page composition used by empty / error / not-found
 * placeholders (icon + h5 + muted copy + optional CTA). Visual chrome lives
 * in `styles/_tables.scss` (`.app-inline-state`) so the three public wrappers
 * stay thin.
 */
@Component({
  selector: 'app-inline-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <section
      class="app-inline-state text-center"
      [attr.role]="tone() === 'danger' ? 'alert' : 'status'"
      [attr.aria-labelledby]="titleId"
    >
      <i
        [class]="icon()"
        [class.app-inline-state__icon--danger]="tone() === 'danger'"
        aria-hidden="true"
      ></i>
      <h5 class="mb-0" [id]="titleId">{{ title() }}</h5>
      @if (message()) {
        <p class="muted-color mb-0">{{ message() }}</p>
      }
      @if (actionLabel()) {
        <button
          mat-flat-button
          class="action-button app-pressable small"
          [class]="actionClass()"
          [class.action-button--primary]="actionClass() !== 'gray'"
          [class.action-button--secondary]="actionClass() === 'gray'"
          type="button"
          (click)="action.emit()"
        >
          {{ actionLabel() }}
        </button>
      }
    </section>
  `,
})
export class InlineStateComponent {
  private static nextId = 0;

  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input('');
  readonly tone = input<'muted' | 'danger'>('muted');
  readonly actionLabel = input<string | null>(null);
  readonly actionClass = input('tagus');
  readonly action = output<void>();
  readonly titleId = `inline-state-title-${InlineStateComponent.nextId++}`;
}
