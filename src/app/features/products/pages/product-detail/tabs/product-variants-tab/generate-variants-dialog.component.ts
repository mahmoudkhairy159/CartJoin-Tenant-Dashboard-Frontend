import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MAX_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, expand, map, reduce } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Attribute } from '@domain/models/attribute.model';
import { GenerateVariantsPayload, ProductVariant } from '@domain/models/product-variant.model';
import { AttributesApiService } from '@features/attributes/services/attributes-api.service';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ProductsApiService } from '../../../../services/products-api.service';

export interface GenerateVariantsDialogData {
  productId: number;
}

/**
 * Picks a value per attribute and posts the cartesian product to
 * `POST .../variants/generate`.
 *
 * `matrix` is `number[][]` — one inner array per attribute the operator
 * touched. `ProductVariantRepository::cartesianProduct()` runs `array_values()`
 * on it before multiplying, so the array's keys (and therefore which attribute
 * id an entry came from) never reach the backend; only the order of the arrays
 * and the value ids inside them matter. An attribute left untouched is simply
 * omitted rather than sent as an empty array, which the request rejects
 * (`matrix.*` requires `min:1`).
 */
@Component({
  selector: 'app-generate-variants-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    TranslatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ 'products.variants.generate.title' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="close()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        @if (status() === 'loading') {
          <app-loading-block [label]="'products.variants.generate.loading' | translate" />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'products.variants.generate.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="load()"
          />
        } @else if (attributes().length === 0) {
          <app-empty-state
            icon="ri-price-tag-3-line"
            [title]="'products.variants.generate.noAttributes.title' | translate"
            [description]="'products.variants.generate.noAttributes.description' | translate"
          />
        } @else {
          <p class="app-dialog__hint">{{ 'products.variants.generate.hint' | translate }}</p>

          <div class="generate-variants__groups">
            @for (attribute of attributes(); track attribute.id) {
              <fieldset class="generate-variants__group">
                <legend>{{ attribute.name ?? '#' + attribute.id }}</legend>
                @if ((attribute.values ?? []).length > 0) {
                  <div class="generate-variants__values">
                    @for (value of attribute.values ?? []; track value.id) {
                      <label class="generate-variants__value">
                        <input
                          type="checkbox"
                          [checked]="isSelected(attribute.id, value.id)"
                          (change)="toggle(attribute.id, value.id)"
                        />
                        <span>{{ value.label ?? value.value ?? '#' + value.id }}</span>
                      </label>
                    }
                  </div>
                } @else {
                  <p class="generate-variants__no-values muted-color mb-0">
                    {{ 'products.variants.generate.noValues' | translate }}
                  </p>
                }
              </fieldset>
            }
          </div>

          @if (overBatchLimit()) {
            <p class="app-field-error" role="alert" id="generate-variants-limit">
              <app-bidi-translate
                [key]="'products.variants.generate.batchLimit'"
                [params]="{ limit: batchLimit }"
              />
            </p>
          } @else {
            <p class="generate-variants__preview" data-testid="generate-variants-preview">
              @if (previewCount(); as count) {
                <app-bidi-translate
                  [key]="'products.variants.generate.preview'"
                  [params]="{ count }"
                />
              } @else {
                {{ 'products.variants.generate.previewEmpty' | translate }}
              }
            </p>
          }

          @if (submitError(); as failure) {
            <p class="app-field-error" role="alert" data-testid="generate-variants-error">
              {{ failure | translate }}
            </p>
          }
        }
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          (click)="close()"
        >
          {{ 'actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--primary small tagus"
          type="button"
          data-testid="generate-variants-submit"
          [disabled]="!canSubmit() || submitting()"
          [attr.aria-describedby]="overBatchLimit() ? 'generate-variants-limit' : null"
          (click)="submit()"
        >
          <i class="ri-shapes-line" aria-hidden="true"></i>
          {{ 'products.variants.generate.action' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-dialog__hint {
      margin: 0 0 15px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .app-field-error {
      margin: 12px 0 0;
      color: var(--dangerColor);
      font-size: var(--cj-text-sm);
    }

    .generate-variants__groups {
      display: grid;
      gap: 16px;
      max-height: 50vh;
      overflow-y: auto;
    }

    .generate-variants__group {
      margin: 0;
      padding: 12px 15px;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
    }

    .generate-variants__group legend {
      padding: 0 6px;
      color: var(--appHeadingColor);
      font-size: var(--cj-text-md);
      font-weight: 500;
    }

    .generate-variants__values {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
    }

    .generate-variants__value {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--cj-text-md);
      cursor: pointer;
    }

    .generate-variants__no-values {
      font-size: var(--cj-text-sm);
    }

    .generate-variants__preview {
      margin: 16px 0 0;
      padding: 10px 15px;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class GenerateVariantsDialogComponent {
  private readonly attributesApi = inject(AttributesApiService);
  private readonly productsApi = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<GenerateVariantsDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<GenerateVariantsDialogComponent, ProductVariant[]>,
  );

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly attributes = signal<readonly Attribute[]>([]);
  readonly submitError = signal<string | null>(null);
  readonly submitting = signal(false);

  /** `attributeId -> selected value ids`, in the order the operator touched them. */
  private readonly selections = signal<ReadonlyMap<number, ReadonlySet<number>>>(new Map());

  readonly matrix = computed<number[][]>(() =>
    Array.from(this.selections().values())
      .map((values) => Array.from(values))
      .filter((values) => values.length > 0),
  );

  readonly previewCount = computed(() => {
    const matrix = this.matrix();
    return matrix.length === 0 ? 0 : matrix.reduce((total, values) => total * values.length, 1);
  });

  /** GenerateVariantsRequest limits each operation independently of existing variants. */
  readonly batchLimit = 500;
  readonly overBatchLimit = computed(() =>
    this.previewCount() > this.batchLimit ||
    this.matrix().reduce((total, values) => total + values.length, 0) > this.batchLimit,
  );
  readonly canSubmit = computed(() =>
    this.status() === 'ready' && this.previewCount() > 0 && !this.overBatchLimit(),
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.status.set('loading');
    const listPage = (page: number) =>
      this.attributesApi.listAttributes({
        page,
        per_page: MAX_PAGE_SIZE,
        sort: { field: 'id', direction: 'asc' },
      }).pipe(
        map((result) => {
          if (result?.pagination?.current_page !== page) {
            throw new Error('errors.generic');
          }
          return result;
        }),
      );

    listPage(1)
      .pipe(
        expand(({ pagination }) =>
          pagination.current_page < pagination.last_page
            ? listPage(pagination.current_page + 1)
            : EMPTY,
        ),
        reduce((items, page) => {
          items.push(...page.items);
          return items;
        }, [] as Attribute[]),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (attributes) => {
          this.attributes.set(attributes);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  isSelected(attributeId: number, valueId: number): boolean {
    return this.selections().get(attributeId)?.has(valueId) ?? false;
  }

  toggle(attributeId: number, valueId: number): void {
    this.submitError.set(null);
    this.selections.update((current) => {
      const next = new Map(current);
      const values = new Set(next.get(attributeId) ?? []);
      if (values.has(valueId)) {
        values.delete(valueId);
      } else {
        values.add(valueId);
      }
      if (values.size > 0) {
        next.set(attributeId, values);
      } else {
        next.delete(attributeId);
      }
      return next;
    });
  }

  submit(): void {
    if (!this.canSubmit() || this.submitting()) {
      return;
    }

    const payload: GenerateVariantsPayload = { matrix: this.matrix() };
    this.submitting.set(true);
    this.submitError.set(null);

    this.productsApi
      .generateVariants(this.data.productId, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (variants) => {
          this.submitting.set(false);
          this.dialogRef.close(variants ?? []);
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
          this.submitError.set(error.message || 'errors.generic');
        },
      });
  }

  close(): void {
    this.dialogRef.close();
  }
}
