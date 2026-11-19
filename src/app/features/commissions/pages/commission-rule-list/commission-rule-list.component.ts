import { commissionUtcInput } from '../../models/commission-effective-time';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import {
  CommissionRule,
  canActivateRule,
  canDeactivateRule,
} from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import {
  COMMISSION_PAGE_SIZE_OPTIONS,
  COMMISSION_RULE_FILTER_SPEC,
  CommissionRuleFilters,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  ruleColumns,
  ruleFilters,
  ruleStatusLabels,
  ruleStatusVariant,
  ruleTypeLabels,
} from '../commission-views';

/**
 * The rules that decide every commission, highest priority first.
 *
 * **The whole screen is `commission.manage`**, reads included — the route file
 * puts that key on every action of `CommissionRuleController`, so there is no
 * read-only view of the rules and nothing here is gated a second time.
 *
 * A rule's **scope is derived**, not returned: the API exposes three nullable
 * id columns and no field saying which one is set.
 */
@Component({
  selector: 'app-commission-rule-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-rule-list.component.html',
  styleUrl: './commission-rule-list.component.scss',
})
export class CommissionRuleListComponent implements OnInit {
  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly confirm = createConfirmAction();

  readonly pageSizeOptions = COMMISSION_PAGE_SIZE_OPTIONS;

  private list!: ListPageController<CommissionRule, CommissionRuleFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => ruleColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => ruleFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => ruleStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => ruleTypeLabels(this.i18n));
  readonly statusVariant = ruleStatusVariant;
  canActivate(row: CommissionRule): boolean {
    return (
      canActivateRule(row.status) &&
      (row.effective_until == null || new Date(row.effective_until).getTime() > Date.now())
    );
  }

  canDeactivate(row: CommissionRule): boolean {
    return (
      !row.has_successor &&
      row.window_status !== 'ended' &&
      !(row.replaces_rule_id != null && row.window_status === 'scheduled') &&
      canDeactivateRule(row.status)
    );
  }

  canScheduleReplacement(row: CommissionRule): boolean {
    return (
      !row.has_successor &&
      canDeactivateRule(row.status) &&
      row.window_status !== 'ended' &&
      (row.type !== CommissionRuleType.FIXED || row.currency_id != null)
    );
  }

  canDelete(row: CommissionRule): boolean {
    return !row.has_successor && row.replaces_rule_id == null && !this.isLocked(row);
  }

  isLocked(row: CommissionRule): boolean {
    return (
      row.window_status === 'ended' ||
      (row.window_status === 'effective' &&
        (row.effective_from != null || row.effective_until != null))
    );
  }

  ngOnInit(): void {
    this.list = new ListPageController<CommissionRule, CommissionRuleFilters>(
      {
        filters: COMMISSION_RULE_FILTER_SPEC,
        fetch: (query) => this.api.listRules(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/commission-rules/new']);
  }

  createBulk(): void {
    void this.router.navigate(['/commission-rules/bulk']);
  }

  windowText(iso: string): string {
    return commissionUtcInput(iso).replace('T', ' ');
  }

  editLink(row: CommissionRule): (string | number)[] {
    return ['/commission-rules', row.id];
  }

  /** A percentage rule's value is a rate; a fixed rule's is an amount. */
  valueText(row: CommissionRule): string {
    const currency = row.currency_code ?? (row.currency_id ? '#' + row.currency_id : '');
    const money = (amount: string) => (currency ? amount + ' ' + currency : amount);
    const base = row.type === CommissionRuleType.PERCENTAGE ? row.value + '%' : money(row.value);
    const parts = [base];
    if (row.fixed_amount !== null && row.fixed_amount !== undefined)
      parts.push('+ ' + money(row.fixed_amount));
    if (row.minimum_amount !== null && row.minimum_amount !== undefined) {
      parts.push(
        this.i18n.instant('commissions.rules.form.fields.minimum') +
          ' ' +
          money(row.minimum_amount),
      );
    }
    if (
      row.type === CommissionRuleType.PERCENTAGE &&
      row.fixed_amount == null &&
      row.minimum_amount == null &&
      currency
    ) {
      parts.push(currency);
    }
    return parts.join(' · ');
  }

  confirmActivate(row: CommissionRule): void {
    this.confirm.run(
      {
        title: 'commissions.rules.activate.title',
        body: 'commissions.rules.activate.prompt',
        confirmLabel: 'commissions.rules.activate.confirm',
        destructive: false,
      },
      () => this.api.activateRule(row.id),
      { success: 'commissions.rules.activate.success', onSuccess: () => this.list.retry() },
    );
  }

  confirmDeactivate(row: CommissionRule): void {
    this.confirm.run(
      {
        title: 'commissions.rules.deactivate.title',
        body: 'commissions.rules.deactivate.prompt',
        confirmLabel: 'commissions.rules.deactivate.confirm',
        destructive: true,
      },
      () => this.api.deactivateRule(row.id),
      { success: 'commissions.rules.deactivate.success', onSuccess: () => this.list.retry() },
    );
  }

  /**
   * Deleting is real here, unlike the loyalty tier next door — the API has a
   * `destroy` route and no soft delete, so the prompt says so.
   */
  confirmDelete(row: CommissionRule): void {
    this.confirm.run(
      {
        title: 'commissions.rules.delete.title',
        body: 'commissions.rules.delete.prompt',
        confirmLabel: 'commissions.rules.delete.confirm',
        destructive: true,
      },
      () => this.api.deleteRule(row.id),
      { success: 'commissions.rules.delete.success', onSuccess: () => this.list.retry() },
    );
  }
}
