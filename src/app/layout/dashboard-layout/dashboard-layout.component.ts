import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { RouteFocusService } from '@core/a11y/route-focus.service';
import { I18nService } from '@core/i18n/i18n.service';
import { FooterComponent } from '@layout/footer/footer.component';
import { HeaderComponent } from '@layout/header/header.component';
import { PageHeaderComponent } from '@layout/page-header/page-header.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { SuspensionBannerComponent } from '@layout/suspension-banner/suspension-banner.component';

@Component({
  selector: 'app-dashboard-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    FooterComponent,
    PageHeaderComponent,
    SuspensionBannerComponent,
    TranslatePipe,
  ],
  template: `
    <a class="skip-link" href="#app-main-content" [attr.inert]="sidebar.drawerOpen() ? '' : null">{{
      'actions.skipToContent' | translate
    }}</a>
    <div>
      <app-sidebar #sidebar />
      <div
        class="main-content d-flex flex-column"
        [class.active]="collapse.collapsed()"
        [attr.inert]="sidebar.drawerOpen() ? '' : null"
      >
        <app-header />
        <main
          id="app-main-content"
          tabindex="-1"
          class="flex-grow-1"
          [class.is-lang-switching]="i18n.switching()"
          [attr.aria-busy]="i18n.switching() ? 'true' : null"
          [attr.inert]="i18n.switching() ? '' : null"
        >
          <app-suspension-banner />
          <app-page-header />
          <router-outlet />
        </main>
        <app-footer />
      </div>
    </div>
    <div class="cdk-visually-hidden" aria-live="polite" aria-atomic="true">
      {{ routeFocus.announcement() }}
    </div>
  `,
  styles: `
    /* Language switch in flight (I18nService.switching): the content dims and
       stops taking input until the new catalogue and refetched data land.
       The header stays live so the busy language control remains visible. */
    #app-main-content {
      min-block-size: 100svh;
      transition: opacity var(--cj-duration-fast) ease;
    }

    #app-main-content.is-lang-switching {
      opacity: 0.5;
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      #app-main-content {
        transition: none;
      }
    }

    /*
     * Ported from Tagus's root app.scss: the shell is a padded content column
     * beside a fixed sidebar; the burger collapse (".active") changes its inline
     * padding only. Logical properties collapse Tagus's mirrored ".rtl-enabled"
     * copy into these single rules.
     */
    .skip-link {
      position: fixed;
      inset-block-start: -100vh;
      inset-inline-start: var(--appSpace6);
      z-index: 9999;
      padding: var(--appSpace3) var(--appSpace5);
      color: var(--blackColor);
      background: var(--appSurfaceColor);
      border-radius: var(--appRadiusControl);
      text-decoration: none;
    }

    .skip-link:focus-visible {
      inset-block-start: var(--appSpace5);
    }

    .main-content {
      overflow: hidden;
      min-height: 100vh;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
      padding: {
        block-start: 114px;
        inline-start: 285px;
        inline-end: 25px;
      }

      &.active {
        padding-inline-start: 85px;
      }
    }

    /* Tagus takes the sidebar off-canvas below 1200px; content goes full width. */
    @media only screen and (max-width: 1199px) {
      .main-content {
        padding: {
          block-start: 114px;
          inline: 25px;
        }

        &.active {
          padding-inline: 25px;
        }
      }
    }

    // At this breakpoint the header is in flow and provides its own spacing.
    @media only screen and (max-width: 991px) {
      .main-content {
        padding-block-start: var(--appSpace3);
      }
    }

    @media only screen and (max-width: 767px) {
      .main-content {
        padding: {
          inline: 15px;
        }

        &.active {
          padding-inline: 15px;
        }
      }
    }

    @media only screen and (min-width: 1200px) and (max-width: 1399px) {
      .main-content {
        padding-inline-start: 265px;

        &.active {
          padding-inline-start: 85px;
        }
      }
    }

    @media only screen and (min-width: 1600px) {
      .main-content {
        padding: {
          inline-start: 325px;
          inline-end: 25px;
        }

        &.active {
          padding-inline-start: 85px;
        }
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly i18n = inject(I18nService);
  readonly collapse = inject(SidebarCollapseService);
  readonly routeFocus = inject(RouteFocusService);

  constructor() {
    this.routeFocus.start();
  }
}
