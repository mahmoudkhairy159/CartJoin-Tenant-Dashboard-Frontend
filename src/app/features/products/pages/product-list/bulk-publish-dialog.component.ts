import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, from, map, mergeMap, of, toArray } from 'rxjs';
import { ProductStatus } from '@domain/enums/product-status';
import { Product } from '@domain/models/product.model';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { MediaCellComponent } from '@shared/components/media-cell/media-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    TranslatePipe,
    LoadingBlockComponent,
    MediaCellComponent,
    StatusChipComponent,
  ],
  template: `
    <header class="bulk-review__header">
      <h2 mat-dialog-title>{{ 'bulkPublication.title' | translate }}</h2>
      <p>{{ 'bulkPublication.selectedCount' | translate: { count: selectedCount } }}</p>
    </header>

    <mat-dialog-content
      class="bulk-review__content"
      role="region"
      tabindex="0"
      [attr.aria-label]="'bulkPublication.checks' | translate"
    >
      @if (loading()) {
        <app-loading-block
          layout="table"
          [columnCount]="2"
          [repeat]="3"
          [label]="'bulkPublication.loading' | translate"
        />
      } @else {
        <div class="bulk-review__summary" role="status">
          <dl>
            <div>
              <dt>{{ 'bulkPublication.readyTotal' | translate }}</dt>
              <dd>{{ pending().length }}</dd>
            </div>
            <div>
              <dt>{{ 'bulkPublication.unavailableTotal' | translate }}</dt>
              <dd>{{ selectedCount - pending().length - publishedCount() }}</dd>
            </div>
            @if (publishedCount()) {
              <div>
                <dt>{{ 'bulkPublication.publishedTotal' | translate }}</dt>
                <dd>{{ publishedCount() }}</dd>
              </div>
            }
          </dl>
        </div>

        <ul class="bulk-review__products" role="list">
          @for (row of rows(); track row.product.id) {
            @let ready = eligible(row);
            @let status = row.published ? 'published' : ready ? 'ready' : 'blocked';
            <li>
              <div class="bulk-review__product">
                <app-media-cell
                  [name]="row.product.name || row.product.sku || '#' + row.product.id"
                  [subtitle]="row.product.name ? row.product.sku : null"
                  [imageUrl]="row.product.image_url"
                  [imageSources]="row.product.image_variants"
                  icon="ri-shopping-bag-3-line"
                />
                <app-status-chip
                  [value]="status"
                  [variant]="row.published || ready ? 'success' : 'neutral'"
                  [outline]="!row.published"
                  [displayLabel]="'bulkPublication.' + status | translate"
                />
              </div>
              @if (row.review; as review) {
                @if (ready) {
                  <details class="bulk-review__preview">
                    <summary>{{ 'bulkPublication.inspect' | translate }}</summary>
                    <div class="bulk-review__preview-content">
                      @for (
                        translation of review.current_content.translations;
                        track translation.locale
                      ) {
                        <p [attr.lang]="translation.locale">
                          <strong
                            ><bdi>{{ translation.name }}</bdi></strong
                          >
                          @if (translation.description) {
                            <span
                              ><bdi>{{ translation.description }}</bdi></span
                            >
                          }
                        </p>
                      }
                      @if (review.current_content.sku; as sku) {
                        <p>
                          {{ 'products.columns.sku' | translate }} <bdi dir="ltr">{{ sku }}</bdi>
                        </p>
                      }
                    </div>
                  </details>
                } @else if (!row.published && review.status === activeStatus) {
                  <p class="bulk-review__note">
                    {{ 'bulkPublication.alreadyPublished' | translate }}
                  </p>
                } @else if (!row.published) {
                  @let blockers = reasons(review);
                  @if (blockers.length) {
                    <ul class="bulk-review__blockers">
                      @for (reason of blockers; track $index) {
                        <li>
                          <bdi>{{ reason }}</bdi>
                        </li>
                      }
                    </ul>
                  }
                }
              }
              @if (row.error) {
                <p class="bulk-review__error" role="alert">
                  <bdi>{{ row.error | translate }}</bdi>
                </p>
              }
            </li>
          }
        </ul>

        @if (pending().length || busy()) {
          <div class="tagus-form-group without-icon bulk-review__reason">
            <label class="app-field-label" [attr.for]="reasonId">
              {{ 'bulkPublication.reason' | translate }}
            </label>
            <textarea
              #note
              class="input-control"
              dir="auto"
              rows="3"
              maxlength="4000"
              required
              [id]="reasonId"
              [attr.aria-describedby]="reasonId + '-hint'"
              [value]="reason()"
              [disabled]="busy()"
              (input)="reason.set(note.value)"
            ></textarea>
            <p class="app-field-hint" [id]="reasonId + '-hint'">
              {{ 'bulkPublication.reasonHint' | translate }}
            </p>
          </div>
        } @else if (!publishedCount()) {
          <p class="bulk-review__notice">{{ 'bulkPublication.noneReady' | translate }}</p>
        }
      }
    </mat-dialog-content>

    <span class="visually-hidden" role="status">
      @if (busy()) {
        {{ 'bulkPublication.publishing' | translate }}
      }
    </span>
    <mat-dialog-actions class="bulk-review__actions" align="end">
      <button
        mat-flat-button
        class="action-button action-button--secondary app-pressable gray"
        type="button"
        [disabled]="busy()"
        (click)="close()"
      >
        {{ 'actions.close' | translate }}
      </button>
      @if (!loading()) {
        <button
          mat-flat-button
          class="action-button action-button--primary app-pressable tagus"
          type="button"
          [disabled]="!canPublish()"
          (click)="publish()"
        >
          @if (busy()) {
            {{ 'bulkPublication.publishing' | translate }}
          } @else {
            {{ 'bulkPublication.publish' | translate: { count: pending().length } }}
          }
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class BulkPublishDialogComponent {
  private readonly api = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialogRef<BulkPublishDialogComponent>);
  private readonly products = inject<readonly Product[]>(MAT_DIALOG_DATA);
  protected readonly activeStatus = ProductStatus.ACTIVE;
  protected readonly reasonId = `${this.dialog.id}-reason`;
  readonly selectedCount = this.products.length;
  readonly rows = signal<ReviewRow[]>([]);
  readonly reason = signal('');
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly pending = computed(() => this.rows().filter((row) => this.eligible(row)));
  readonly publishedCount = computed(() => this.rows().filter((row) => row.published).length);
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

  protected readonly reasons = (review: ProductReviewState): string[] =>
    Object.values(review.publication_errors ?? {}).flat();

  protected readonly eligible = (row: ReviewRow): boolean =>
    !row.published && !!row.review?.can_approve && this.reasons(row.review).length === 0;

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
