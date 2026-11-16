import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { AlertComponent } from '@shared/components/alert/alert.component';

export type AuthAlertTone = 'danger' | 'success' | 'warning';

@Component({
  selector: 'app-auth-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AlertComponent],
  template: `
    @if (messageKey(); as key) {
      <app-alert [tone]="tone()">{{ key | translate }}</app-alert>
    }
  `,
})
export class AuthAlertComponent {
  readonly message = input<string | null>(null);
  readonly tone = input<AuthAlertTone>('danger');
  readonly messageKey = computed(() =>
    this.message() === 'validation.summary' ? 'auth.validationSummary' : this.message(),
  );
}
