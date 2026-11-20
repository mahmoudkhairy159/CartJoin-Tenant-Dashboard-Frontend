import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA, MatSnackBarRef } from '@angular/material/snack-bar';
import { TranslatePipe } from '@ngx-translate/core';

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
  imports: [TranslatePipe],
  template: `
    <div
      class="app-toast-card {{ kindClass() }}"
      [attr.role]="persistent() ? 'alert' : 'status'"
    >
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
      @if (persistent()) {
        <button
          type="button"
          class="app-toast-card__dismiss"
          [attr.aria-label]="'actions.dismiss' | translate"
          (click)="dismiss()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        --toast-accent: var(--cj-info);

        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: var(--appSpace3);
        align-items: center;
        min-width: min(360px, calc(100vw - 32px));
        max-width: min(520px, calc(100vw - 32px));
        padding: var(--appSpace3) var(--appSpace4);
        color: var(--cj-text);
        background: var(--cj-elevated);
        border: var(--appHairlineWidth) solid var(--cj-border);
        border-radius: var(--cj-radius-md);
        box-shadow: var(--cj-elevation-2), var(--cj-inset-highlight);
      }

      .app-toast-card__dismiss {
        display: inline-grid;
        place-items: center;
        inline-size: var(--cj-size-touch);
        block-size: var(--cj-size-touch);
        margin: calc(var(--cj-space-2) * -1);
        padding: 0;
        border: 0;
        border-radius: var(--cj-radius-sm);
        background: transparent;
        color: var(--cj-muted);
        font-size: var(--cj-text-lg);
        cursor: pointer;
        transition: background-color var(--cj-duration-fast) var(--cj-ease-out);
      }

      .app-toast-card__dismiss:hover {
        background: var(--cj-sunken);
        color: var(--cj-ink);
      }

      .app-toast-card--success {
        --toast-accent: var(--cj-success);
      }

      .app-toast-card--error {
        --toast-accent: var(--cj-danger);
      }

      .app-toast-card--info {
        --toast-accent: var(--cj-info);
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
        font-size: var(--cj-text-md);
        font-weight: 400;
        line-height: var(--cj-leading-normal);
        overflow-wrap: anywhere;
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
  private readonly snackBarRef = inject(MatSnackBarRef, { optional: true });

  /** Errors stay until the owner dismisses them; success/info time out. */
  protected readonly persistent = computed(() => this.data.kind === 'error');

  protected dismiss(): void {
    this.snackBarRef?.dismiss();
  }

  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);
}
