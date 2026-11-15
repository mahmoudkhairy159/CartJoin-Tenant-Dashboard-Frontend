import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export type AlertTone = 'danger' | 'success' | 'warning' | 'info';

/**
 * Tagus `ui-kit/alerts` port for in-page feedback: the form-level 422/5xx
 * summary above a form, a standing notice on a record ("reversal is tenant-side
 * only"), an outcome-unknown warning after an ambiguous write, or a success
 * confirmation that stays on screen. Toasts remain the transport for
 * transient feedback; this component is for messages the operator needs to
 * keep reading.
 *
 * Rendered as Tagus's `.alert` with the leading-edge rule the auth screens
 * already use, so a message annotates the surface it sits on instead of
 * outweighing it. Tone picks the icon, the status tokens and the live-region
 * role: `alert` (assertive) for danger, `status` (polite) otherwise. A danger
 * alert takes focus when it appears, because it substitutes for the field the
 * operator just submitted from.
 */
@Component({
  selector: 'app-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: {
    class: 'app-alert-host',
  },
  template: `
    <div
      class="app-alert"
      [class]="'app-alert app-alert--' + tone()"
      [attr.role]="role()"
      [attr.tabindex]="focusOnShow() ? -1 : null"
      #banner
    >
      <i
        class="app-alert__icon"
        [class]="'app-alert__icon ' + resolvedIcon()"
        aria-hidden="true"
      ></i>
      <div class="app-alert__body">
        @if (title(); as heading) {
          <strong class="app-alert__title">{{ heading }}</strong>
        }
        <div class="app-alert__message"><ng-content /></div>
      </div>
      @if (dismissible()) {
        <button
          type="button"
          class="app-alert__close"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="dismissed.emit()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .app-alert {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-block-end: 20px;
      padding: 12px 15px;
      border-radius: var(--appRadiusControl);
      border-inline-start: 3px solid transparent;
      font-size: 13.5px;
      line-height: 1.55;
    }

    .app-alert:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
    }

    .app-alert__icon {
      flex-shrink: 0;
      font-size: 17px;
      line-height: 1.35;
    }

    .app-alert__body {
      flex: 1 1 auto;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .app-alert__title {
      display: block;
      margin-block-end: 2px;
      font-weight: 500;
    }

    .app-alert__message :is(p, ul, ol):last-child {
      margin-block-end: 0;
    }

    .app-alert__close {
      display: inline-grid;
      place-items: center;
      flex-shrink: 0;
      width: 26px;
      height: 26px;
      margin-block: -3px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      font-size: 16px;
      cursor: pointer;
      transition: background-color var(--app-motion-duration) var(--app-motion-ease);
    }

    .app-alert__close:hover,
    .app-alert__close:focus-visible {
      background-color: rgba(0, 0, 0, 0.06);
    }

    .app-alert--danger {
      border-inline-start-color: var(--appNegativeColor);
      background-color: var(--appNegativeSoftColor);
      color: var(--appNegativeColor);
    }

    .app-alert--success {
      border-inline-start-color: var(--appPositiveColor);
      background-color: var(--appPositiveSoftColor);
      color: var(--appPositiveColor);
    }

    .app-alert--warning {
      border-inline-start-color: var(--appWarningColor);
      background-color: var(--appWarningSoftColor);
      color: var(--appWarningColor);
    }

    .app-alert--info {
      border-inline-start-color: var(--heraBlueColor);
      background-color: var(--appNeutralSoftColor);
      color: var(--appTextColor);
    }

    .app-alert--info .app-alert__icon,
    .app-alert--info .app-alert__title {
      color: var(--heraBlueColor);
    }
  `,
})
export class AlertComponent {
  readonly tone = input<AlertTone>('danger');
  /** Optional bold first line. */
  readonly title = input<string | null>(null);
  /** Remix Icon class; defaults per tone. */
  readonly icon = input<string | null>(null);
  readonly dismissible = input(false);
  /** Move focus to the banner when it renders; defaults to danger only. */
  readonly autofocus = input<boolean | null>(null);
  readonly dismissed = output<void>();

  private readonly banner = viewChild<ElementRef<HTMLElement>>('banner');

  readonly role = computed(() => (this.tone() === 'danger' ? 'alert' : 'status'));
  readonly focusOnShow = computed(() => this.autofocus() ?? this.tone() === 'danger');
  readonly resolvedIcon = computed(() => {
    const explicit = this.icon();
    if (explicit) {
      return explicit;
    }
    switch (this.tone()) {
      case 'success':
        return 'ri-checkbox-circle-line';
      case 'warning':
        return 'ri-alarm-warning-line';
      case 'info':
        return 'ri-information-line';
      default:
        return 'ri-error-warning-line';
    }
  });

  constructor() {
    effect(() => {
      if (!this.focusOnShow()) {
        return;
      }
      const banner = this.banner();
      if (banner !== undefined) {
        queueMicrotask(() => banner.nativeElement.focus({ preventScroll: false }));
      }
    });
  }
}
