import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { translatedComputed } from '@core/i18n/translated-computed';
import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityType } from '@shared/utils/entity-destinations';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';

import { SettlementLine } from '../../models/settlement-line.model';
import { SettlementsApiService } from '../../services/settlements-api.service';

@Component({
  selector: 'app-settlement-lines',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
    MoneyPipe,
    TranslatePipe,
  ],
  templateUrl: './settlement-lines.component.html',
})
export class SettlementLinesComponent {
  readonly settlementId = input.required<number>();

  private readonly api = inject(SettlementsApiService);
  private readonly i18n = inject(I18nService);
  private readonly query = signal<DataTablePageEvent>({ page: 1, per_page: 15 });

  readonly state = signal<Paginated<SettlementLine> | 'loading' | 'error'>('loading');
  readonly columns = translatedComputed<readonly DataTableColumn<SettlementLine>[]>(() =>
    ['line_type_label', 'source', 'description', 'amount', 'effective_at'].map((key) => ({
      key,
      header: this.i18n.instant('settlements.lines.columns.' + key),
    })),
  );

  constructor() {
    combineLatest([toObservable(this.settlementId), toObservable(this.query)])
      .pipe(
        switchMap(([id, query]) =>
          this.api.listLines(id, query.page, query.per_page).pipe(
            map((page) => page ?? ('error' as const)),
            catchError(() => of('error' as const)),
            startWith('loading' as const),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  load(event: DataTablePageEvent = this.query()): void {
    this.query.set({ ...event });
  }

  sourceEntity(kind: string): EntityType | null {
    switch (kind) {
      case 'sale':
      case 'commission':
      case 'coupon_funding':
      case 'price_list_funding':
        return 'commission';
      case 'carry_forward':
        return 'settlement';
      default:
        return null;
    }
  }

  direction(kind: string, amount: string): string {
    if (kind === 'carry_forward') return 'settlements.lines.carried';
    if (!/[1-9]/.test(amount)) return 'settlements.lines.neutral';
    return amount.startsWith('-') ? 'settlements.lines.debit' : 'settlements.lines.credit';
  }
}
