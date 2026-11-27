import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SETTINGS_OVERVIEW_LINKS } from './settings-overview-links';

@Component({
  selector: 'app-settings-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, RouterLink, TranslatePipe, HasPermissionDirective],
  template: `
    <mat-card class="mb-25 tagus-card settings-overview">
      <nav [attr.aria-label]="'settingsOverview.title' | translate">
        <ul class="settings-overview__links">
          @for (link of links; track link.path) {
            <li *appHasPermission="link.permission">
              <a [routerLink]="link.path">
                <span>{{ link.label | translate }}</span>
                <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
              </a>
            </li>
          }
        </ul>
      </nav>
    </mat-card>
  `,
  styles: [`
    .settings-overview {
      max-inline-size: 60ch;
    }

    .settings-overview__links {
      margin: 0;
      padding: 0;
      list-style: none;

      li + li {
        border-block-start: var(--appHairlineWidth) solid var(--appHairlineColor);
      }

      a {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--appSpace3);
        min-block-size: var(--appTouchTarget);
        padding: var(--appSpace2) var(--appSpace3);
        border-radius: var(--appRadiusControl);
        color: var(--appHeadingColor);
        overflow-wrap: anywhere;

        &:hover,
        &:focus-visible {
          color: var(--appLinkColor);
          background: var(--appHoverSurfaceColor);
        }

        &:focus-visible {
          outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
          outline-offset: calc(-1 * var(--appHairlineWidth));
        }

        i {
          flex: none;
          font-size: var(--appIconSize);
        }
      }
    }

    :host-context([dir='rtl']) .settings-overview__links i {
      transform: scaleX(-1);
    }
  `],
})
export class SettingsOverviewComponent {
  readonly links = SETTINGS_OVERVIEW_LINKS;
}
