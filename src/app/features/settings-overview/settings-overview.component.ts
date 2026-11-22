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
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5>{{ 'settingsOverview.title' | translate }}</h5>
      </mat-card-header>
      <mat-card-content>
        <ul class="list-group list-group-flush">
          @for (link of links; track link.path) {
            <li *appHasPermission="link.permission" class="list-group-item">
              <a [routerLink]="link.path">{{ link.label | translate }}</a>
            </li>
          }
        </ul>
      </mat-card-content>
    </mat-card>
  `,
})
export class SettingsOverviewComponent {
  readonly links = SETTINGS_OVERVIEW_LINKS;
}
