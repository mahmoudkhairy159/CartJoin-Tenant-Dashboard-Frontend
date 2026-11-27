import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SETTINGS_OVERVIEW_LINKS } from './settings-overview-links';

@Component({
  selector: 'app-settings-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatTabsModule, RouterLink, TranslatePipe, HasPermissionDirective],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5>{{ 'settingsOverview.title' | translate }}</h5>
      </mat-card-header>
      <mat-card-content>
        <nav mat-tab-nav-bar [tabPanel]="settingsPanel" mat-stretch-tabs="false" class="settings-overview__tabs" [attr.aria-label]="'settingsOverview.title' | translate">
          @for (link of links; track link.path) {
            <a *appHasPermission="link.permission" mat-tab-link [routerLink]="link.path">{{ link.label | translate }}</a>
          }
        </nav>
        <mat-tab-nav-panel #settingsPanel />
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .settings-overview__tabs {
      max-inline-size: 100%;
      overflow-x: auto;
    }
  `],
})
export class SettingsOverviewComponent {
  readonly links = SETTINGS_OVERVIEW_LINKS;
}
