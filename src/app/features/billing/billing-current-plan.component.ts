import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { BillingCycle } from '@domain/enums/billing-cycle';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { BillingOverview, billingPlanName } from './billing.models';

@Component({
  selector: 'app-billing-current-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    MoneyPipe,
    TranslatePipe,
  ],
  templateUrl: './billing-current-plan.component.html',
  styleUrl: './billing-current-plan.component.scss',
})
export class BillingCurrentPlanComponent {
  readonly overview = input.required<BillingOverview>();
  readonly loading = input.required<boolean>();
  readonly disabled = input.required<boolean>();
  readonly cancelChange = output<void>();
  readonly toggleCancellation = output<void>();

  readonly cycles = BillingCycle;
  readonly language = inject(I18nService).language;
  readonly planName = billingPlanName;
}
