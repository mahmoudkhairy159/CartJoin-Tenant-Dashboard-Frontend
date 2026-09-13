import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorPageComponent } from '@shared/components/error-page/error-page.component';

/**
 * Registered twice in `app.routes.ts`: as the shell's wildcard, where it sits
 * between header and footer, and as the top-level wildcard with
 * `data.fullscreen`, where nothing else is on the page and it owns the viewport.
 */
@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, ErrorPageComponent],
  template: `
    <app-error-page
      icon="ri-emotion-sad-line"
      [title]="'errors.notFound.title' | translate"
      [message]="'errors.notFound.message' | translate"
      [actionLabel]="'errors.backToDashboard' | translate"
      [fullscreen]="fullscreen"
    />
  `,
})
export class NotFoundComponent {
  readonly fullscreen = inject(ActivatedRoute).snapshot.data['fullscreen'] === true;
}
