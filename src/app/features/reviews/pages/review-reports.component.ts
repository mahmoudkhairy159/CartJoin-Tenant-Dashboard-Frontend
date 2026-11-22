import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize, switchMap } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { ReviewReport } from '@domain/models/review.model';
import { ReviewsApiService } from '../services/reviews-api.service';

@Component({
  selector: 'app-review-reports',
  imports: [DatePipe, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-3">
      <h1>{{ 'reviews.reports.title' | translate }}</h1>
      <a routerLink="..">{{ 'reviews.list.title' | translate }}</a>
      @if (failed()) {
        <p role="alert">{{ 'errors.generic' | translate }}</p>
        <button type="button" class="btn btn-secondary" (click)="load()">{{ 'actions.retry' | translate }}</button>
      } @else if (page(); as current) {
        @for (report of current.items; track report.id) {
          <article class="d-flex flex-wrap align-items-center gap-3 border-bottom py-3">
            <a [routerLink]="['..', report.review_id]">{{ 'reviews.detail.title' | translate }} #{{ report.review_id }}</a>
            <span>{{ report.reason_label }}</span>
            <time [attr.datetime]="report.created_at">{{ report.created_at | date: 'medium' }}</time>
            <button type="button" class="btn btn-secondary" [disabled]="busy()" (click)="resolve(report.id)">
              {{ 'reviews.reports.resolve' | translate }}
            </button>
          </article>
        } @empty {
          <p>{{ 'reviews.reports.empty' | translate }}</p>
        }
        @if (current.pagination.last_page > 1) {
          <nav class="d-flex align-items-center gap-2 py-3" [attr.aria-label]="'reviews.reports.title' | translate">
            <button type="button" class="btn btn-secondary" [disabled]="busy() || current.pagination.current_page <= 1"
              (click)="load(current.pagination.current_page - 1)">{{ 'reviews.reports.previous' | translate }}</button>
            <span>{{ current.pagination.current_page }} / {{ current.pagination.last_page }}</span>
            <button type="button" class="btn btn-secondary" [disabled]="busy() || current.pagination.current_page >= current.pagination.last_page"
              (click)="load(current.pagination.current_page + 1)">{{ 'reviews.reports.next' | translate }}</button>
          </nav>
        }
      } @else {
        <p role="status">{{ 'reviews.list.loading' | translate }}</p>
      }
    </section>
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
