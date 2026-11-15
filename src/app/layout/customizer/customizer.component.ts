import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemePreferences, ThemeService } from '@core/preferences/theme.service';
import { CustomizerStateService } from './customizer-state.service';

/**
 * Ported from Tagus's theme customizer
 * (`customizer-settings/customizer-settings.component.{html,scss}`): the gear
 * `settings-sidebar` drawer with `switch-btn` rows per preference.
 * Tagus's RTL switch is deliberately not ported — here RTL follows the UI
 * language (plan §8.3), and the envato "Buy Tagus" link must not ship.
 */
@Component({
  selector: 'app-customizer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, MatButtonModule, MatDividerModule],
  host: {
    '(document:keydown.escape)': 'close()',
  },
  template: `
    <div
      id="app-customizer-panel"
      class="settings-sidebar bg-white box-shadow"
      [class.active]="open()"
      [attr.aria-label]="'nav.appearance' | translate"
      [attr.inert]="open() ? null : ''"
    >
      <div class="settings-header bg-gray p-20">
        <div class="d-flex align-items-center justify-content-space-between">
          <h5 #heading class="m-0" tabindex="-1">{{ 'nav.appearance' | translate }}</h5>
          <button
            type="button"
            mat-icon-button
            class="settings-close"
            [attr.aria-label]="'actions.close' | translate"
            (click)="close()"
          >
            <i class="ri-close-line" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="settings-body">
        @for (option of options; track option.key) {
          <div class="p-20">
            <span class="sub-title d-block mb-12 fw-medium">{{ option.label | translate }}</span>
            <button
              type="button"
              class="switch-btn"
              [class.active]="theme.state()[option.key]"
              role="switch"
              [attr.aria-checked]="theme.state()[option.key]"
              [attr.aria-label]="option.label | translate"
              (click)="toggle(option.key)"
            ></button>
          </div>
          <mat-divider />
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
    }
    .settings-sidebar {
      position: fixed;
      inset-block: 0;
      inset-inline-end: 0;
      inline-size: min(var(--appDrawerWidth), 100vw);
      z-index: 2221;
      visibility: hidden;
      opacity: 0;
      border-inline-start: var(--appHairlineWidth) solid var(--appBorderColor);
      border-start-start-radius: var(--appRadiusCard);
      border-end-start-radius: var(--appRadiusCard);
      transition: opacity var(--app-motion-duration) var(--app-motion-ease);
      &.active {
        visibility: visible;
        opacity: 1;
      }
    }
    .settings-body {
      overflow-y: auto;
      max-block-size: calc(100% - var(--appSpace8) * 2);
    }
    .settings-close {
      position: relative;
      inline-size: var(--appTouchTarget);
      block-size: var(--appTouchTarget);
      border-radius: var(--appRadiusControl);
      color: var(--appTextColor);
      background: transparent;
      box-shadow: none;
      i {
        font-size: var(--appIconSize);
      }
    }
    .switch-btn {
      position: relative;
      inline-size: var(--appSwitchWidth);
      block-size: var(--appTouchTarget);
      border: 0;
      background: transparent;
      cursor: pointer;
      &::after {
        content: '';
        position: absolute;
        inset-inline: 0;
        inset-block-start: 50%;
        transform: translateY(-50%);
        block-size: var(--appSwitchHeight);
        border: var(--appHairlineWidth) solid var(--appBorderColor);
        border-radius: var(--appRadiusControl);
        background: var(--appMutedSurfaceColor);
      }
      &::before {
        content: '';
        position: absolute;
        inset-inline-start: var(--appSpace1);
        inset-block-start: 50%;
        transform: translateY(-50%);
        z-index: 1;
        inline-size: var(--appSwitchThumb);
        block-size: var(--appSwitchThumb);
        border-radius: var(--appRadiusBadge);
        background: var(--appMutedTextColor);
      }
      &.active::before {
        inset-inline-start: calc(100% - var(--appSwitchThumb) - var(--appSpace1));
        background: var(--heraBlueColor);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .settings-sidebar {
        transition: none;
      }
    }
  `,
})
export class CustomizerComponent {
  readonly theme = inject(ThemeService);
  private readonly customizer = inject(CustomizerStateService);
  readonly open = this.customizer.open;

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private wasOpen = false;

  constructor() {
    // Runs after the template has applied `inert`, so the heading is
    // focusable by the time we reach for it. Skips the initial render.
    afterRenderEffect(() => {
      const open = this.open();
      if (open === this.wasOpen) {
        return;
      }
      this.wasOpen = open;
      if (open) {
        this.heading().nativeElement.focus();
      } else {
        this.customizer.restoreFocus();
      }
    });
  }

  /** Escape closes the drawer and hands focus back to the gear button. */
  close(): void {
    this.customizer.close();
  }

  readonly options: readonly {
    key: Exclude<keyof ThemePreferences, 'appearance'>;
    label: string;
  }[] = [
    { key: 'sidebarDark', label: 'appearance.sidebarDark' },
    { key: 'headerDark', label: 'appearance.headerDark' },
    { key: 'sidebarRight', label: 'appearance.sidebarRight' },
    { key: 'sidebarHidden', label: 'appearance.sidebarHidden' },
    { key: 'cardBorder', label: 'appearance.cardBorder' },
    { key: 'cardRounded', label: 'appearance.cardRounded' },
  ];

  toggle(key: Exclude<keyof ThemePreferences, 'appearance'>): void {
    this.theme.update(key, !this.theme.state()[key]);
  }
}
