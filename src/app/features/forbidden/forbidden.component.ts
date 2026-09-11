import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorPageComponent } from '@shared/components/error-page/error-page.component';

@Component({
  selector: 'app-forbidden',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, ErrorPageComponent],
  template: `
    <app-error-page
      icon="ri-forbid-line"
      [title]="'errors.forbidden.title' | translate"
      [message]="'errors.forbidden.message' | translate"
      [actionLabel]="'errors.backToDashboard' | translate"
    />
  `,
})
export class ForbiddenComponent {}
