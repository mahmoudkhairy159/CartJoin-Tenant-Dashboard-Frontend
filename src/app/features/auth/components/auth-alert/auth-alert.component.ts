import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export type AuthAlertTone = 'danger' | 'success' | 'warning';

/**
 * The one feedback banner every authentication screen uses. Tone picks the
 * Tagus `.alert` variant, the icon, and the announcement role: `alert` for
 * errors (assertive), `status` for everything else (polite).
 *
 * A danger banner receives focus when it appears (`tabindex="-1"`), because it
 * substitutes for the field the operator just submitted from — without moving
 * focus, a screen reader announces the error into the void while the visual
 * user's attention is still on the submit button.
 */
@Component({
  selector: 'app-auth-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (messageKey(); as key) {
      <div
        class="alert"
        [class.alert-danger]="tone() === 'danger'"
        [class.alert-success]="tone() === 'success'"
        [class.alert-warning]="tone() === 'warning'"
        [attr.role]="role()"
        tabindex="-1"
        #banner
      >
        <i [class]="icon()" aria-hidden="true"></i>
        <span>{{ key | translate }}</span>
      </div>
    }
  `,
  styles: `
    /* Status banners: a tinted rule on the leading edge instead of a full-bleed
       block, so a message never outweighs the form it annotates. Ported from
       Tagus's .alert tokens (styles/_ui-kit.scss) with the leading-edge rule. */
    .alert {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-block-end: 20px;
      padding: 12px 15px;
      border-radius: 8px;
      border-inline-start: 3px solid transparent;
      font-size: 13.5px;
      line-height: 1.55;

      &:focus-visible {
        outline: 2px solid var(--heraBlueColor);
        outline-offset: 2px;
      }

      i {
        flex-shrink: 0;
        font-size: 17px;
        line-height: 1.35;
      }
    }

    .alert-success {
      border-inline-start-color: var(--appPositiveColor);
      background-color: var(--appPositiveSoftColor);
      color: var(--appPositiveColor);
    }

    .alert-danger {
      border-inline-start-color: var(--appNegativeColor);
      background-color: var(--appNegativeSoftColor);
      color: var(--appNegativeColor);
    }

    .alert-warning {
      border-inline-start-color: var(--appWarningColor);
      background-color: var(--appWarningSoftColor);
      color: var(--appWarningColor);
    }

    :host-context(body.dark-theme) .alert-warning {
      color: var(--appWarningColor);
    }
  `,
})
export class AuthAlertComponent {
  /** Translation key; `null` renders nothing. */
  readonly message = input<string | null>(null);
  readonly tone = input<AuthAlertTone>('danger');
  readonly messageKey = computed(() =>
    this.message() === 'validation.summary' ? 'auth.validationSummary' : this.message(),
  );

  private readonly banner = viewChild<ElementRef<HTMLElement>>('banner');

  readonly role = computed(() => (this.tone() === 'danger' ? 'alert' : 'status'));
  readonly icon = computed(() => {
    switch (this.tone()) {
      case 'success':
        return 'ri-checkbox-circle-line';
      case 'warning':
        return 'ri-alarm-warning-line';
      default:
        return 'ri-error-warning-line';
    }
  });

  constructor() {
    effect(() => {
      const message = this.message();
      if (message === null || this.tone() !== 'danger') {
        return;
      }
      // Optional query: on the first flip the banner node may not exist yet,
      // and the view-child signal re-fires once it renders.
      const banner = this.banner();
      if (banner !== undefined) {
        queueMicrotask(() => banner.nativeElement.focus());
      }
    });
  }
}
