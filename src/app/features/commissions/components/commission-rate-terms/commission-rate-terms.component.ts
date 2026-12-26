import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionRateSnapshot } from '@domain/models/commission.model';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { commissionUtcInput } from '../../models/commission-effective-time';

@Component({
  selector: 'app-commission-rate-terms',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, TranslatePipe],
  template: `
    @let terms = rate();
    <dl class="entity-detail__facts">
      <div class="entity-detail__fact">
        <dt>{{ 'commissions.rateTerms.value' | translate }}</dt>
        <dd>
          <bdi dir="ltr">
            @if (terms.type === percentage) {
              {{ terms.value }}%
            } @else {
              {{ terms.value | money: currencyLabel() }}
            }
          </bdi>
        </dd>
      </div>
      @if (terms.fixed_amount !== null && terms.fixed_amount !== undefined) {
        <div class="entity-detail__fact">
          <dt>{{ 'commissions.rules.form.fields.flat' | translate }}</dt>
          <dd>
            <bdi dir="ltr">{{ terms.fixed_amount | money: currencyLabel() }}</bdi>
          </dd>
        </div>
      }
      @if (terms.minimum_amount !== null && terms.minimum_amount !== undefined) {
        <div class="entity-detail__fact">
          <dt>{{ 'commissions.rules.form.fields.minimum' | translate }}</dt>
          <dd>
            <bdi dir="ltr">{{ terms.minimum_amount | money: currencyLabel() }}</bdi>
          </dd>
        </div>
      }
      @if (terms.as_of; as asOf) {
        <div class="entity-detail__fact">
          <dt>{{ 'commissions.rateTerms.asOf' | translate }}</dt>
          <dd>
            <bdi dir="ltr">{{ utc(asOf) }}</bdi>
          </dd>
        </div>
      }
      @if (terms.effective_from; as starts) {
        <div class="entity-detail__fact">
          <dt>{{ 'commissions.rules.form.fields.starts' | translate }}</dt>
          <dd>
            <bdi dir="ltr">{{ utc(starts) }}</bdi>
          </dd>
        </div>
      }
      @if (terms.effective_until; as ends) {
        <div class="entity-detail__fact">
          <dt>{{ 'commissions.rules.form.fields.ends' | translate }}</dt>
          <dd>
            <bdi dir="ltr">{{ utc(ends) }}</bdi>
          </dd>
        </div>
      }
    </dl>
  `,
})
export class CommissionRateTermsComponent {
  readonly rate = input.required<CommissionRateSnapshot>();
  readonly currency = input<string | null>(null);
  readonly percentage = CommissionRuleType.PERCENTAGE;
  readonly currencyLabel = computed(() => {
    const id = this.rate().currency_id;
    return this.currency() ?? (id ? '#' + id : null);
  });

  utc(value: string): string {
    return commissionUtcInput(value).replace('T', ' ');
  }
}
