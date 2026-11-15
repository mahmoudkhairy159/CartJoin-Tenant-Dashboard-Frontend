import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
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
 *
 * Laid out as a storefront gallery would be: the first image is the cover, so
 * it gets a large hero preview, and the rest sit in a thumbnail rail below —
 * rather than one undifferentiated grid where the cover has no more visual
 * weight than image four.
 */
@Component({
  selector: 'app-product-images-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BidiTranslateComponent, TranslatePipe, HasPermissionDirective, ActionButtonComponent, EmptyStateComponent],
  template: `
    <div class="product-images__header">
      <div class="product-images__summary">
        <h6>{{ 'products.images.title' | translate }}</h6>
        <p><app-bidi-translate [key]="'products.images.count'" [params]="{ count: count() }" /></p>
      </div>
    </div>

    <div
      class="product-images__dropzone"
      *appHasPermission="permissions.update"
      [class.is-busy]="busy()"
      [class.is-dragging]="dragging()"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      <label class="product-images__dropzone-label">
        <input
          type="file"
          accept="image/*"
          data-testid="product-image-input"
          [disabled]="busy()"
          (change)="onFile($event)"
        />
        <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
        <span class="product-images__dropzone-prompt">
          {{ 'products.images.actions.upload' | translate }}
        </span>
        <span class="product-images__dropzone-hint">{{ 'products.images.hint' | translate }}</span>
      </label>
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
    } @else if (previewImage(); as preview) {
      <figure class="product-images__hero" data-testid="product-image-hero">
        @if (images().length > 1) {
          <button
            type="button"
            class="product-images__hero-nav product-images__hero-nav--prev"
            data-testid="product-image-hero-prev"
            [attr.aria-label]="'products.images.actions.previewPrevious' | translate"
            (click)="showPreview(previewIndex() - 1)"
          >
            <i class="ri-arrow-left-s-line" aria-hidden="true"></i>
          </button>
        }

        <img [src]="preview.url" [alt]="preview.alt_text ?? ''" />

        @if (previewIndex() === 0) {
          <figcaption class="product-images__hero-badge">
            <i class="ri-star-fill" aria-hidden="true"></i>
            {{ 'products.images.cover' | translate }}
          </figcaption>
        }

        @if (images().length > 1) {
          <button
            type="button"
            class="product-images__hero-nav product-images__hero-nav--next"
            data-testid="product-image-hero-next"
            [attr.aria-label]="'products.images.actions.previewNext' | translate"
            (click)="showPreview(previewIndex() + 1)"
          >
            <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
          </button>
        }
      </figure>

      <ul class="product-images__rail" data-testid="product-images-grid">
        @for (image of images(); track image.id; let index = $index) {
          <li
            class="product-images__thumb"
            [class.is-cover]="index === 0"
            [class.is-previewed]="index === previewIndex()"
            [attr.data-testid]="'product-image-' + image.id"
          >
            <div class="product-images__thumb-frame">
              <button
                type="button"
                class="product-images__thumb-preview"
                [attr.aria-label]="
                  'products.images.actions.preview' | translate: { position: index + 1 }
                "
                [attr.aria-pressed]="index === previewIndex()"
                (click)="showPreview(index)"
              >
                <img [src]="image.url" [alt]="image.alt_text ?? ''" loading="lazy" />
              </button>

              @if (index !== 0) {
                <span class="product-images__position-badge">{{ index + 1 }}</span>
              }

              <div class="product-images__thumb-actions" *appHasPermission="permissions.update">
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
            </div>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .product-images__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
      margin-block-end: 16px;
      flex-wrap: wrap;
    }

    .product-images__summary h6 {
      margin: 0 0 4px;
      color: var(--appHeadingColor);
      font-size: 15px;
      font-weight: 500;
    }

    .product-images__summary p {
      margin: 0;
      color: var(--appTextColor);
      font-size: 13px;
    }

    /* Same dashed-dropzone language as the import dialog, so "drop a file here"
       reads consistently across the app rather than inventing a second motif. */
    .product-images__dropzone {
      position: relative;
      margin-block-end: 20px;
      border: 1px dashed var(--appControlBorderColor);
      border-radius: var(--appRadiusCard);
      background-color: var(--appTintSurfaceColor);
      transition:
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .product-images__dropzone.is-dragging {
      border-color: var(--heraBlueColor);
      background-color: var(--appTintFillColor);
    }

    .product-images__dropzone.is-busy {
      opacity: 0.6;
      pointer-events: none;
    }

    .product-images__dropzone-label {
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 28px 20px;
      cursor: pointer;
    }

    .product-images__dropzone-label input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }

    .product-images__dropzone-label i {
      color: var(--heraBlueColor);
      font-size: 28px;
      line-height: 1;
    }

    .product-images__dropzone-prompt {
      color: var(--appHeadingColor);
      font-size: 14px;
      font-weight: 500;
    }

    .product-images__dropzone-hint {
      color: var(--appTextColor);
      font-size: 12px;
    }

    .product-images__dropzone-label:focus-within {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
      border-radius: var(--appRadiusCard);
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

    /* The cover gets real visual weight — a wide hero, not a tile the same
       size as every other photo — so the operator can tell at a glance which
       image the storefront actually leads with. */
    .product-images__hero {
      position: relative;
      margin: 0 0 14px;
      overflow: hidden;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background-color: var(--appTintSurfaceColor);
      box-shadow: var(--appCardShadow);
    }

    .product-images__hero img {
      display: block;
      width: 100%;
      max-height: 360px;
      object-fit: contain;
      background-color: var(--appElevatedSurfaceColor);
    }

    .product-images__hero-badge {
      position: absolute;
      inset-block-start: 14px;
      inset-inline-start: 14px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 12px;
      border-radius: var(--appRadiusPill);
      background-color: var(--appWarningSoftColor);
      color: var(--appWarningColor);
      font-size: 12px;
      font-weight: 500;
      box-shadow: var(--appCardShadow);
    }

    .product-images__hero-badge i {
      font-size: 12px;
    }

    .product-images__hero-nav {
      position: absolute;
      inset-block-start: 50%;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background-color: var(--appElevatedSurfaceColor);
      color: var(--appHeadingColor);
      box-shadow: var(--appCardShadow);
      cursor: pointer;
      transform: translateY(-50%);
      transition:
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .product-images__hero-nav:hover {
      background-color: var(--heraBlueColor);
      color: var(--whiteColor);
    }

    .product-images__hero-nav i {
      font-size: 20px;
    }

    .product-images__hero-nav--prev {
      inset-inline-start: 14px;
    }

    .product-images__hero-nav--next {
      inset-inline-end: 14px;
    }

    .product-images__rail {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
      gap: 14px;
      list-style: none;
      padding: 0;
      margin: 0;
    }

    .product-images__thumb {
      min-width: 0;
    }

    .product-images__thumb-frame {
      position: relative;
      overflow: hidden;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background-color: var(--appTintSurfaceColor);
      transition:
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .product-images__thumb.is-cover .product-images__thumb-frame {
      border-color: var(--appWarningColor);
      outline: 1px solid var(--appWarningColor);
    }

    .product-images__thumb.is-previewed .product-images__thumb-frame {
      border-color: var(--heraBlueColor);
      outline: 2px solid var(--heraBlueColor);
    }

    .product-images__thumb-frame:hover {
      border-color: var(--heraBlueColor);
      box-shadow: var(--appCardShadow);
    }

    /* The preview trigger is a real, separate button from the move/delete
       actions below — a button cannot legally contain another button, and
       nesting them made hit-testing unreliable. */
    .product-images__thumb-preview {
      display: block;
      width: 100%;
      padding: 0;
      border: none;
      background: none;
      cursor: pointer;
    }

    .product-images__thumb-preview:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: -2px;
    }

    .product-images__thumb-preview img {
      display: block;
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
    }

    .product-images__position-badge {
      position: absolute;
      inset-block-start: 8px;
      inset-inline-start: 8px;
      min-width: 18px;
      padding: 2px 7px;
      border-radius: var(--appRadiusPill);
      background-color: var(--appElevatedSurfaceColor);
      color: var(--appTextColor);
      font-size: 11px;
      font-weight: 500;
      line-height: 1.6;
      text-align: center;
      box-shadow: var(--appCardShadow);
    }

    .product-images__thumb-actions {
      position: absolute;
      inset-block-end: 0;
      inset-inline: 0;
      display: flex;
      justify-content: center;
      gap: 4px;
      padding: 8px 6px;
      background: linear-gradient(to top, var(--appScrimColor), transparent);
      opacity: 0;
      transform: translateY(4px);
      transition:
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
    }

    .product-images__thumb-frame:hover .product-images__thumb-actions,
    .product-images__thumb-frame:focus-within .product-images__thumb-actions {
      opacity: 1;
      transform: translateY(0);
    }

    @media (hover: none) {
      .product-images__thumb-actions {
        position: static;
        background: none;
        opacity: 1;
        transform: none;
        padding-block-start: 6px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .product-images__dropzone,
      .product-images__thumb-frame,
      .product-images__thumb-actions {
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
  readonly dragging = signal(false);
  readonly uploadError = signal<string | null>(null);

  readonly count = computed(() => this.images().length);

  /** Which image the hero currently shows large — clamped so a delete/reorder can't strand it. */
  private readonly previewIndexSignal = signal(0);
  readonly previewIndex = computed(() =>
    Math.min(this.previewIndexSignal(), Math.max(this.images().length - 1, 0)),
  );
  readonly previewImage = computed(() => this.images()[this.previewIndex()] ?? null);

  constructor() {
    effect(() => this.images.set([...this.initialImages()]));
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.upload(file ?? null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.busy()) {
      this.dragging.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.upload(event.dataTransfer?.files?.[0] ?? null);
  }

  showPreview(index: number): void {
    const clamped = Math.min(Math.max(index, 0), this.images().length - 1);
    if (clamped >= 0) {
      this.previewIndexSignal.set(clamped);
    }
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

  private upload(file: File | null): void {
    if (!file || this.busy()) {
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
