import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA } from '@angular/material/snack-bar';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  readonly kind: ToastKind;
  readonly message: string;
}

const TOAST_ICONS: Readonly<Record<ToastKind, string>> = {
  success: 'ri-check-line',
  error: 'ri-error-warning-line',
  info: 'ri-information-line',
};

@Component({
  selector: 'app-toast',
  standalone: true,
  template: `
    <div class="app-toast-card {{ kindClass() }}" role="status">
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        --toast-accent: var(--appEnumBlue);

        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: var(--appSpace3);
        align-items: center;
        min-width: min(360px, calc(100vw - 32px));
        max-width: min(520px, calc(100vw - 32px));
        padding: var(--appSpace3) var(--appSpace4);
        color: var(--appTextColor);
        background: var(--appRaisedSurfaceColor);
        border: var(--appHairlineWidth) solid var(--appBorderColor);
        border-radius: var(--appRadiusCard);
        box-shadow: var(--appCardShadow);
      }

      .app-toast-card--success {
        --toast-accent: var(--appPositiveColor);
      }

      .app-toast-card--error {
        --toast-accent: var(--appNegativeColor);
      }

      .app-toast-card--info {
        --toast-accent: var(--appEnumBlue);
      }

      .app-toast-card__icon {
        display: inline-grid;
        place-items: center;
        inline-size: var(--appSpace4);
        block-size: var(--appSpace4);
        color: var(--toast-accent);
        background: transparent;
        border-radius: var(--appRadiusControl);
        font-size: var(--appSpace4);
        line-height: 1;
      }

      .app-toast-card__message {
        min-width: 0;
        color: var(--appTextColor);
        font-size: 14px;
        font-weight: 400;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }

      :host-context(body.dark-theme) .app-toast-card {
        color: var(--appTextColor);
        background: var(--appRaisedSurfaceColor);
        border-color: var(--appBorderColor);
        box-shadow: none;
      }

      :host-context(body.dark-theme) .app-toast-card__message {
        color: var(--appTextColor);
      }

      @media (prefers-reduced-motion: reduce) {
        .app-toast-card {
          animation: none;
          transition: none;
        }
      }

      @media (max-width: 575px) {
        .app-toast-card {
          min-width: calc(100vw - 24px);
          padding: var(--appSpace3) var(--appSpace4);
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);

  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);
}
