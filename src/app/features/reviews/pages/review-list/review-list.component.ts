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
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Review } from '@domain/models/review.model';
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
import { REVIEW_FILTER_SPEC, ReviewFilters } from '../../models/review-filters.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import {
  ratingStars,
  reviewColumns,
  reviewFilters,
  reviewStatusLabels,
  reviewStatusVariant,
} from '../review-views';

/**
 * Customer reviews awaiting moderation, and everything already decided.
 *
 * ⚠️ **There is no export.** `reviews.export` is catalogued but no route
 * references it, so there is no button here — one would have nothing to call.
 *
 * Moderation happens on the detail page: approving is one key, rejecting
 * another, and rejecting needs a reason, so it is not a row action.
 */
@Component({
  selector: 'app-review-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    HasPermissionDirective,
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
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewListComponent implements OnInit {
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  private list!: ListPageController<Review, ReviewFilters>;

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

  readonly columns = translatedComputed(() => reviewColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => reviewFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));
  readonly statusVariant = reviewStatusVariant;
  readonly stars = ratingStars;

  readonly verifiedLabels = translatedComputed<Record<string | number, string>>(() => ({
    0: this.i18n.instant('reviews.unverified'),
    1: this.i18n.instant('reviews.verified'),
  }));

  ngOnInit(): void {
    this.list = new ListPageController<Review, ReviewFilters>(
      {
        filters: REVIEW_FILTER_SPEC,
        fetch: (query) => this.api.listReviews(query),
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

  detailLink(row: Review): (string | number)[] {
    return ['/reviews', row.id];
  }
}
