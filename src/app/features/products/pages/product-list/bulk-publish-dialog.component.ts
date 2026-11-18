import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, from, map, mergeMap, of, toArray } from 'rxjs';
import { Product } from '@domain/models/product.model';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductReviewCommand, ProductReviewState } from '../../models/product-review.model';

interface ReviewRow {
  product: Product;
  review?: ProductReviewState;
  error?: string;
  published?: boolean;
  command?: ProductReviewCommand;
}

@Component({
  selector: 'app-bulk-publish-dialog',
  imports: [MatDialogModule, MatButtonModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ 'bulkPublication.title' | translate }}</h2>
    <mat-dialog-content>
      @if (loading()) {
        <p role="status">{{ 'bulkPublication.loading' | translate }}</p>
      }
      @for (row of rows(); track row.product.id) {
        <section>
          <strong>{{ row.product.name || row.product.sku }}</strong>
          @if (row.published) {
            <p role="status">{{ 'bulkPublication.published' | translate }}</p>
          } @else if (row.review; as review) {
            @if (eligible(row)) {
              <details>
                <summary>{{ 'bulkPublication.inspect' | translate }}</summary>
                @for (
                  translation of review.current_content.translations;
                  track translation.locale
                ) {
                  <p dir="auto">{{ translation.name }} · {{ translation.description }}</p>
                }
                <p>
                  <bdi>{{ review.current_content.sku }}</bdi>
                </p>
              </details>
            } @else {
              <p>{{ 'bulkPublication.blocked' | translate }}</p>
              @for (reason of reasons(review); track $index) {
                <p>{{ reason }}</p>
              }
            }
          }
          @if (row.error) {
            <p role="alert">{{ row.error | translate }}</p>
          }
        </section>
      }
      <label
        >{{ 'bulkPublication.reason' | translate }}
        <textarea
          #note
          maxlength="4000"
          [value]="reason()"
          [disabled]="busy()"
          (input)="reason.set(note.value)"
        ></textarea>
      </label>
    </mat-dialog-content>
    <mat-dialog-actions>
      <button mat-button type="button" [disabled]="busy()" (click)="close()">
        {{ 'actions.close' | translate }}
      </button>
      <button mat-flat-button type="button" [disabled]="!canPublish()" (click)="publish()">
        {{ 'bulkPublication.publish' | translate: { count: pending().length } }}
      </button>
    </mat-dialog-actions>
  `,
})
export class BulkPublishDialogComponent {
  private readonly api = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialogRef<BulkPublishDialogComponent>);
  private readonly products = inject<readonly Product[]>(MAT_DIALOG_DATA);
  readonly rows = signal<ReviewRow[]>([]);
  readonly reason = signal('');
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly pending = computed(() => this.rows().filter((row) => this.eligible(row)));
  readonly canPublish = computed(
    () =>
      !this.loading() &&
      !this.busy() &&
      this.pending().length > 0 &&
      this.reason().trim().length >= 10,
  );

  constructor() {
    from(this.products)
      .pipe(
        mergeMap(
          (product) =>
            this.api.reviewState(product.id).pipe(
              map((review) => ({
                product,
                review,
                error: review ? undefined : 'bulkPublication.unavailable',
              })),
              catchError(() => of({ product, error: 'bulkPublication.unavailable' })),
            ),
          3,
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rows) => {
        this.rows.set(rows.sort((a, b) => a.product.id - b.product.id));
        this.loading.set(false);
      });
  }

  reasons(review: ProductReviewState): string[] {
    return Object.values(review.publication_errors ?? {}).flat();
  }

  eligible(row: ReviewRow): boolean {
    return !row.published && !!row.review?.can_approve && !this.reasons(row.review).length;
  }

  publish(): void {
    if (!this.canPublish()) return;
    const message = this.reason().trim();
    this.busy.set(true);
    this.dialog.disableClose = true;
    from(this.pending())
      .pipe(
        mergeMap((row) => {
          const review = row.review!;
          if (row.command?.message !== message) {
            row.command = {
              expected_revision: review.revision,
              content_fingerprint: review.content_fingerprint,
              idempotency_key: crypto.randomUUID(),
              message,
            };
          }
          return this.api.publish(row.product.id, row.command).pipe(
            map(() => ({ ...row, published: true, error: undefined })),
            catchError((failure: { message?: string; statusCode?: number }) =>
              of({
                ...row,
                review: failure.statusCode === 409 ? undefined : review,
                error: failure.message || 'bulkPublication.unavailable',
              }),
            ),
          );
        }, 3),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) =>
          this.rows.update((rows) =>
            rows.map((row) => (row.product.id === result.product.id ? result : row)),
          ),
        complete: () => {
          this.busy.set(false);
          this.dialog.disableClose = false;
        },
      });
  }

  close(): void {
    this.dialog.close();
  }
}
