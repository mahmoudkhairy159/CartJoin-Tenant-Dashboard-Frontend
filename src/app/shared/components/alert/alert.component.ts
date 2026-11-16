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
 * A neutral raised surface and hairline keep feedback quiet. Only the small
 * icon carries its semantic color. Danger messages keep assertive live-region
 * announcements and optional focus; other messages announce politely.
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
      gap: var(--appSpace3);
      margin-block-end: var(--appSpace5);
      padding: var(--appSpace3) var(--appSpace4);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background: var(--appRaisedSurfaceColor);
      color: var(--appTextColor);
      font-size: var(--appTextBody);
      line-height: 1.6;
    }
    .app-alert:focus-visible,
    .app-alert__close:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: var(--appSpace1);
    }
    .app-alert__icon {
      flex: none;
      inline-size: var(--appSpace4);
      font-size: var(--appSpace4);
      line-height: 1.6;
    }
    .app-alert__body {
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .app-alert__title {
      display: block;
      margin-block-end: var(--appSpace1);
      color: var(--appHeadingColor);
      font-weight: 500;
    }
    .app-alert__message :is(p, ul, ol):last-child {
      margin-block-end: 0;
    }
    .app-alert__close {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: var(--appTouchTarget);
      block-size: var(--appTouchTarget);
      padding: 0;
      border: 0;
      border-radius: var(--appRadiusControl);
      background: transparent;
      color: var(--appMutedTextColor);
      cursor: pointer;
    }
    .app-alert__close:hover {
      background: var(--appHoverSurfaceColor);
    }
    .app-alert--danger .app-alert__icon {
      color: var(--appNegativeColor);
    }
    .app-alert--success .app-alert__icon {
      color: var(--appPositiveColor);
    }
    .app-alert--warning .app-alert__icon {
      color: var(--appWarningColor);
    }
    .app-alert--info .app-alert__icon {
      color: var(--appEnumBlue);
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
