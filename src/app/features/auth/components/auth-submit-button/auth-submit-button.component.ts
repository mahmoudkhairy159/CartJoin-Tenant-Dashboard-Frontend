import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/**
 * The one submit-button pattern every authentication screen uses. States, in
 * precedence order: cooldown (label shows the remaining seconds) → busy
 * (spinner plus the busy label) → idle. `secondary` renders Tagus's `.gray`
 * variant (the verify-code resend action).
 *
 * Labels arrive already translated so this component stays presentational and
 * pages keep ownership of their copy keys.
 */
@Component({
  selector: 'app-auth-submit-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <button
      mat-flat-button
      [attr.type]="type()"
      class="action-button app-pressable small d-block fw-medium"
      [class.action-button--primary]="variant() === 'primary'"
      [class.action-button--secondary]="variant() === 'secondary'"
      [class.tagus]="variant() === 'primary'"
      [class.gray]="variant() === 'secondary'"
      [disabled]="disabled()"
      [attr.aria-busy]="busy()"
      (click)="onPress()"
    >
      @if (cooldownLabel(); as label) {
        {{ label }}
      } @else if (busy()) {
        <i class="ri-loader-4-line auth-submit__spinner" aria-hidden="true"></i>
        {{ busyText() }}
      } @else {
        {{ label() }}
      }
    </button>
  `,
  styleUrl: './auth-submit-button.component.scss',
})
export class AuthSubmitButtonComponent {
  /** Idle label (already translated). */
  readonly label = input.required<string>();
  /** Busy label (already translated); falls back to the idle label. */
  readonly busyLabel = input<string | null>(null);
  /** Cooldown label with remaining seconds (already translated); null when idle. */
  readonly cooldownLabel = input<string | null>(null);
  readonly variant = input<'primary' | 'secondary'>('primary');
  /** `submit` keeps native form submission (Enter key); `button` for actions like resend. */
  readonly type = input<'submit' | 'button'>('submit');
  readonly busy = input(false);
  readonly disabled = input(false);
  readonly pressed = output<void>();

  readonly busyText = computed(() => this.busyLabel() ?? this.label());

  onPress(): void {
    // A type="submit" button drives the form through ngSubmit; emitting here
    // as well would fire the handler twice.
    if (this.type() === 'button') {
      this.pressed.emit();
    }
  }
}
