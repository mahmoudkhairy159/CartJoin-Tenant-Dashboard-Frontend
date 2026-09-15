import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProductImage } from '@domain/models/product-variant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { PRODUCT_PERMISSIONS } from '../../../../products.permissions';
import { ProductsApiService } from '../../../../services/products-api.service';

/** Mirrors the backend's `image` rule; checked before a byte is uploaded. */
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * A product's photographs.
 *
 * Tenant-only, like variants. Three things shape this screen:
 *
 * - **Upload is plain multipart, not the presigned flow.** The controller takes
 *   the file itself and answers 201 with the new `{ id, url }`, so there is no
 *   S3 round trip to orchestrate.
 * - **Reorder is replace-all.** `PUT .../images/reorder` takes `ids` as the
 *   complete list in the wanted order, not a pair to swap, so every id is sent
 *   on every move. An id left out has an undefined position afterwards.
 * - **The list comes from the product itself.** There is no images index route;
 *   `GET product/products/{id}` eager-loads `images`, so the parent supplies
 *   them and a change here asks the parent to refresh.
 */
@Component({
  selector: 'app-product-images-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, HasPermissionDirective, ActionButtonComponent, EmptyStateComponent],
  template: `
    <div class="product-images__toolbar">
      <div class="product-images__summary">
        <h6>{{ 'products.images.title' | translate }}</h6>
        <p>{{ 'products.images.count' | translate: { count: count() } }}</p>
      </div>

      <div class="product-images__upload-group" *appHasPermission="permissions.update">
        <label class="product-images__upload" [class.is-busy]="busy()">
          <input
            type="file"
            accept="image/*"
            data-testid="product-image-input"
            [disabled]="busy()"
            (change)="onFile($event)"
          />
          <span>
            <i class="ri-upload-2-line" aria-hidden="true"></i>
            {{ 'products.images.actions.upload' | translate }}
          </span>
        </label>
        <p class="product-images__hint">{{ 'products.images.hint' | translate }}</p>
      </div>
    </div>

    @if (uploadError(); as message) {
      <p class="product-images__error" role="alert" data-testid="product-image-error">
        <i class="ri-error-warning-line" aria-hidden="true"></i>
        {{ message | translate }}
      </p>
    }

    @if (images().length === 0) {
      <app-empty-state
        data-testid="product-images-empty"
        icon="ri-image-line"
        [title]="'products.images.empty.title' | translate"
        [description]="'products.images.empty.description' | translate"
      />
    } @else {
      <ul class="product-images__grid" data-testid="product-images-grid">
        @for (image of images(); track image.id; let index = $index) {
          <li class="product-images__item" [attr.data-testid]="'product-image-' + image.id">
            <figure class="product-images__frame">
              <img [src]="image.url" [alt]="image.alt_text ?? ''" loading="lazy" />

              @if (index === 0) {
                <span class="product-images__cover-badge">
                  <i class="ri-star-fill" aria-hidden="true"></i>
                  {{ 'products.images.cover' | translate }}
                </span>
              } @else {
                <span class="product-images__position-badge">{{ index + 1 }}</span>
              }

              <div class="product-images__item-actions" *appHasPermission="permissions.update">
                <app-action-button
                  variant="secondary"
                  icon="ri-arrow-left-line"
                  [disabled]="index === 0 || busy()"
                  [testId]="'move-product-image-earlier-' + image.id"
                  [ariaLabel]="'products.images.actions.moveEarlier' | translate"
                  (clicked)="move(index, index - 1)"
                />
                <app-action-button
                  variant="danger"
                  icon="ri-delete-bin-line"
                  [disabled]="busy()"
                  [testId]="'delete-product-image-' + image.id"
                  [ariaLabel]="'products.images.actions.delete' | translate"
                  (clicked)="confirmDelete(image)"
                />
                <app-action-button
                  variant="secondary"
                  icon="ri-arrow-right-line"
                  [disabled]="index === images().length - 1 || busy()"
                  [testId]="'move-product-image-later-' + image.id"
                  [ariaLabel]="'products.images.actions.moveLater' | translate"
                  (clicked)="move(index, index + 1)"
                />
              </div>
            </figure>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .product-images__toolbar {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
      margin-block-end: 20px;
      flex-wrap: wrap;
    }

    .product-images__summary h6 {
      margin: 0 0 4px;
      color: var(--appHeadingColor);
      font-size: 15px;
      font-weight: 600;
    }

    .product-images__summary p {
      margin: 0;
      color: var(--appTextColor);
      font-size: 13px;
    }

    .product-images__upload-group {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }

    .product-images__upload input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }

    .product-images__upload span {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      border: 1px dashed var(--appControlBorderColor);
      border-radius: var(--appRadiusButton);
      color: var(--heraBlueColor);
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      transition: var(--transition);

      i {
        font-size: 16px;
      }
    }

    .product-images__upload:hover span {
      border-color: var(--heraBlueColor);
      background-color: var(--appTintFillColor);
    }

    .product-images__upload.is-busy span {
      opacity: 0.6;
      cursor: progress;
    }

    .product-images__upload:focus-within span {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
    }

    .product-images__hint {
      margin: 0;
      color: var(--appTextColor);
      font-size: 11.5px;
    }

    .product-images__error {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 20px;
      padding: 10px 14px;
      border-radius: var(--appRadiusCard);
      background-color: var(--appNegativeSoftColor);
      color: var(--appNegativeColor);
      font-size: 13px;
    }

    .product-images__grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 18px;
      list-style: none;
      padding: 0;
      margin: 0;
    }

    .product-images__item {
      min-width: 0;
    }

    .product-images__frame {
      position: relative;
      margin: 0;
      overflow: hidden;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background-color: var(--appTintSurfaceColor);
      transition: var(--transition);
    }

    .product-images__frame:hover,
    .product-images__frame:focus-within {
      border-color: var(--heraBlueColor);
      box-shadow: var(--appCardShadow);
    }

    .product-images__frame img {
      display: block;
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
    }

    .product-images__cover-badge,
    .product-images__position-badge {
      position: absolute;
      inset-block-start: 10px;
      inset-inline-start: 10px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 9px;
      border-radius: var(--appRadiusPill);
      font-size: 11px;
      font-weight: 700;
      line-height: 1.6;
      box-shadow: var(--appCardShadow);
    }

    .product-images__cover-badge {
      background-color: var(--appWarningSoftColor);
      color: var(--appWarningColor);

      i {
        font-size: 11px;
      }
    }

    .product-images__position-badge {
      min-width: 20px;
      justify-content: center;
      background-color: var(--appElevatedSurfaceColor);
      color: var(--appTextColor);
    }

    .product-images__item-actions {
      position: absolute;
      inset-block-end: 0;
      inset-inline: 0;
      display: flex;
      justify-content: center;
      gap: 6px;
      padding: 10px 8px;
      background: linear-gradient(to top, var(--appScrimColor), transparent);
      opacity: 0;
      transform: translateY(4px);
      transition: var(--transition);
    }

    .product-images__frame:hover .product-images__item-actions,
    .product-images__frame:focus-within .product-images__item-actions {
      opacity: 1;
      transform: translateY(0);
    }

    @media (hover: none) {
      .product-images__item-actions {
        position: static;
        background: none;
        opacity: 1;
        transform: none;
        padding-block-start: 8px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .product-images__upload span,
      .product-images__frame,
      .product-images__item-actions {
        transition: none;
      }
    }
  `,
})
export class ProductImagesTabComponent {
  private readonly api = inject(ProductsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly productId = input.required<number>();
  /** The product's own `images`, as loaded by the detail endpoint. */
  readonly initialImages = input<readonly ProductImage[]>([]);

  readonly permissions = PRODUCT_PERMISSIONS;
  readonly images = signal<readonly ProductImage[]>([]);
  readonly busy = signal(false);
  readonly uploadError = signal<string | null>(null);

  readonly count = computed(() => this.images().length);

  constructor() {
    effect(() => this.images.set([...this.initialImages()]));
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    const rejection = validate(file);
    if (rejection) {
      this.uploadError.set(rejection);
      return;
    }

    this.uploadError.set(null);
    this.busy.set(true);

    this.api
      .uploadImage(this.productId(), file)
      .pipe(
        tap((image) => {
          if (image) {
            this.images.update((current) => [...current, image]);
            this.toast.success('products.images.uploaded');
          }
        }),
        catchError((error: ApiError) => {
          this.uploadError.set(error.message || 'errors.generic');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ complete: () => this.busy.set(false) });
  }

  /**
   * Optimistic: the grid reorders immediately and the whole id list is sent.
   * A failure restores the previous order rather than leaving the screen
   * showing an arrangement the server did not accept.
   */
  move(from: number, to: number): void {
    const current = [...this.images()];
    const moved = current[from];
    if (!moved || to < 0 || to >= current.length) {
      return;
    }

    const previous = [...current];
    current.splice(from, 1);
    current.splice(to, 0, moved);
    this.images.set(current);
    this.busy.set(true);

    this.api
      .reorderImages(this.productId(), { ids: current.map((image) => image.id) })
      .pipe(
        catchError((error: ApiError) => {
          this.images.set(previous);
          this.toast.error(error.message || 'errors.generic');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ complete: () => this.busy.set(false) });
  }

  confirmDelete(image: ProductImage): void {
    this.confirm.run(
      {
        title: 'products.images.delete.title',
        body: 'products.images.delete.prompt',
        confirmLabel: 'products.images.actions.delete',
        destructive: true,
      },
      () => this.api.deleteImage(this.productId(), image.id),
      {
        success: 'products.images.delete.success',
        onSuccess: () =>
          this.images.update((current) => current.filter((row) => row.id !== image.id)),
      },
    );
  }
}

/** The backend's `image` rule, enforced before the upload rather than after. */
function validate(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'products.images.errors.type';
  }
  if (file.size > MAX_BYTES) {
    return 'products.images.errors.size';
  }
  return null;
}
