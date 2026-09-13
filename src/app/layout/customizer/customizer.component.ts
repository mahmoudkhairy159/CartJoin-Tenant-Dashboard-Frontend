import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemePreferences, ThemeService } from '@core/preferences/theme.service';

/**
 * Ported from Tagus's theme customizer
 * (`customizer-settings/customizer-settings.component.{html,scss}`): the gear
 * fab plus `settings-sidebar` drawer with `switch-btn` rows per preference.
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
          <i class="ri-palette-line" aria-hidden="true"></i>
        </div>
      </div>
      <div class="settings-body">
        @for (option of options; track option.key) {
          <div class="p-20">
            <span class="sub-title d-block mb-12 fw-semibold">{{ option.label | translate }}</span>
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

    <button
      #trigger
      type="button"
      mat-fab
      class="tagus settings-btn"
      [class.active]="open()"
      [attr.aria-expanded]="open()"
      aria-controls="app-customizer-panel"
      [attr.aria-label]="'nav.appearance' | translate"
      (click)="open.set(!open())"
    >
      <i class="ri-settings-3-line" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    /*
     * Ported from Tagus's customizer-settings.component.scss. Tagus mirrors
     * every offset under a component-scoped ".component-rtl-enabled" class;
     * logical properties collapse that into one rule set each.
     */
    .settings-sidebar {
      bottom: 0;
      opacity: 0;
      inset-inline-end: -100%;
      width: 300px;
      height: 100%;
      z-index: 2221;
      position: fixed;
      visibility: hidden;
      border-radius: 10px 0 0 10px;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);

      .settings-header {
        top: 0;
        inset-inline: 0;
        z-index: 2;
        position: absolute;
      }

      .settings-body {
        padding-top: 80px;

        .switch-btn {
          width: 60px;
          height: 30px;
          cursor: pointer;
          position: relative;
          border-radius: 30px;
          display: inline-block;
          border: 1px solid #ededed;
          background-color: transparent;

          &::before {
            inset-inline-start: 4px;
            width: 22px;
            content: '';
            bottom: 3px;
            height: 22px;
            border-radius: 50%;
            position: absolute;
            background-color: #dad9d9;
            transition:
              color var(--app-motion-duration) var(--app-motion-ease),
              background-color var(--app-motion-duration) var(--app-motion-ease),
              border-color var(--app-motion-duration) var(--app-motion-ease),
              box-shadow var(--app-motion-duration) var(--app-motion-ease),
              transform var(--app-motion-duration) var(--app-motion-ease),
              opacity var(--app-motion-duration) var(--app-motion-ease);
          }

          &.active::before {
            inset-inline-start: 31px;
            background-color: var(--heraBlueColor) !important;
          }
        }
      }

      &.active {
        inset-inline-end: 0;
        opacity: 1;
        visibility: visible;
      }
    }

    .settings-btn {
      inset-inline-end: 20px;
      bottom: 20px;
      z-index: 2221;
      position: fixed;
      color: var(--whiteColor);
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);

      &.active {
        inset-inline-end: 320px;
      }
    }

    :host-context(body.dark-theme) {
      .settings-sidebar {
        .settings-body {
          .switch-btn {
            border-color: #413e3e !important;

            &::before {
              background-color: var(--whiteColor);
            }

            &.active::before {
              background-color: var(--heraBlueColor);
            }
          }
        }
      }
    }

    @media only screen and (max-width: 767px) {
      .settings-sidebar {
        width: 260px;
      }

      .settings-btn {
        inset-inline-end: 15px;
        width: 50px;
        bottom: 15px;
        height: 50px;

        &.active {
          inset-inline-end: 265px;
        }
      }
    }
  `,
})
export class CustomizerComponent {
  readonly theme = inject(ThemeService);
  readonly open = signal(false);

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  // The fab carries MatButton, so without `read` the query would yield the directive.
  private readonly trigger = viewChild.required('trigger', { read: ElementRef<HTMLElement> });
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
      (open ? this.heading() : this.trigger()).nativeElement.focus();
    });
  }

  /** Escape closes the drawer and hands focus back to the gear button. */
  close(): void {
    if (this.open()) {
      this.open.set(false);
    }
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
