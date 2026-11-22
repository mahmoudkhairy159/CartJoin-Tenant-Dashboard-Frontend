import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize, switchMap } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { ReviewReport } from '@domain/models/review.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ReviewsApiService } from '../services/reviews-api.service';

@Component({
  selector: 'app-review-reports',
  imports: [
    DatePipe,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'reviews.reports.title' | translate">
      <app-action-button entityCardActions variant="secondary" [routerLink]="['..']">
        {{ 'reviews.list.title' | translate }}
      </app-action-button>

      @if (failed()) {
        <app-error-state
          [title]="'reviews.list.error.title' | translate"
          [message]="'errors.generic' | translate"
          [retryLabel]="'actions.retry' | translate"
          (retry)="load()"
        />
      } @else if (page(); as current) {
        @if (current.items.length) {
          <ul class="reports">
            @for (report of current.items; track report.id) {
              <li class="reports__row">
                <div class="reports__summary">
                  <strong><bdi>{{ report.reason_label }}</bdi></strong>
                  <div class="reports__meta">
                    <a [routerLink]="['..', report.review_id]">
                      {{ 'reviews.detail.title' | translate }} <bdi>#{{ report.review_id }}</bdi>
                    </a>
                    <time [attr.datetime]="report.created_at">{{ report.created_at | date: 'medium' }}</time>
                  </div>
                </div>
                <app-action-button variant="secondary" [disabled]="busy()" (clicked)="resolve(report.id)">
                  {{ 'reviews.reports.resolve' | translate }}
                </app-action-button>
              </li>
            }
          </ul>
        } @else {
          <app-empty-state [title]="'reviews.reports.empty' | translate" />
        }

        @if (current.pagination.last_page > 1) {
          <nav class="reports__pagination" [attr.aria-label]="'reviews.reports.title' | translate">
            <app-action-button
              variant="secondary"
              [disabled]="busy() || current.pagination.current_page <= 1"
              (clicked)="load(current.pagination.current_page - 1)"
            >
              {{ 'reviews.reports.previous' | translate }}
            </app-action-button>
            <bdi>{{ current.pagination.current_page }} / {{ current.pagination.last_page }}</bdi>
            <app-action-button
              variant="secondary"
              [disabled]="busy() || current.pagination.current_page >= current.pagination.last_page"
              (clicked)="load(current.pagination.current_page + 1)"
            >
              {{ 'reviews.reports.next' | translate }}
            </app-action-button>
          </nav>
        }
      } @else {
        <app-loading-block layout="table" [columnCount]="3" [label]="'reviews.list.loading' | translate" />
      }
    </app-entity-card>
  `,
  styles: `
    .reports {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .reports__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--appSpace3) var(--appSpace4);
      padding-block: var(--appSpace4);
    }

    .reports__row + .reports__row,
    .reports__pagination {
      border-block-start: var(--appHairlineWidth) solid var(--appBorderColor);
    }

    .reports__summary {
      display: grid;
      gap: var(--appSpace1);
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    .reports__meta,
    .reports__pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      color: var(--appMutedTextColor);
      gap: var(--appSpace2) var(--appSpace3);
    }

    .reports__pagination {
      justify-content: flex-end;
      padding-block-start: var(--appSpace4);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ReviewReportsComponent {
  private readonly reviews = inject(ReviewsApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly page = signal<Paginated<ReviewReport> | null>(null);
  readonly busy = signal(false);
  readonly failed = signal(false);

  constructor() {
    this.load();
  }

  load(page = 1): void {
    this.loadPage(this.reviews.listReports(page));
  }

  resolve(id: number): void {
    this.loadPage(this.reviews.resolveReport(id).pipe(
      switchMap(() => this.reviews.listReports()),
    ));
  }

  private loadPage(request: Observable<Paginated<ReviewReport> | undefined>): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.page.set(result ?? null),
      error: () => this.failed.set(true),
    });
  }
}
