import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ProductQuestion } from '@domain/models/review.model';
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
import { QUESTION_FILTER_SPEC, QuestionFilters } from '../../models/review-filters.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import {
  questionColumns,
  questionFilters,
  questionStatusLabels,
  questionStatusVariant,
} from '../review-views';

/**
 * Product questions shoppers have asked.
 *
 * **Questions borrow the review permission keys.** Reading this list is
 * `reviews.show`, publishing is `reviews.approve` and answering is
 * `reviews.respond` — there are no question keys of their own, which is worth
 * knowing when granting a role "review moderation".
 */
@Component({
  selector: 'app-question-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './question-list.component.html',
  styleUrl: './question-list.component.scss',
})
export class QuestionListComponent implements OnInit {
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<ProductQuestion, QuestionFilters>;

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

  readonly columns = translatedComputed(() => questionColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => questionFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => questionStatusLabels(this.i18n));
  readonly statusVariant = questionStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<ProductQuestion, QuestionFilters>(
      {
        filters: QUESTION_FILTER_SPEC,
        fetch: (query) => this.api.listQuestions(query),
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

  detailLink(row: ProductQuestion): (string | number)[] {
    return ['/questions', row.id];
  }
}
