import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { personInitials } from '@shared/utils/person-initials';

export type MediaCellShape = 'circle' | 'rounded';
export type MediaCellSize = 'sm' | 'md';
export type MediaCellFallback = 'initials' | 'icon';

/**
 * A fixed image or fallback beside a name and optional subtitle. Table lists
 * can use the image and text layouts in separate columns.
 *
 * The media comes first in the DOM, so it sits at the inline-start: left in
 * English, right in Arabic. Layout rules are global (`.app-media-cell` in
 * `styles/_tables.scss`) so plain markup can reuse them and so the defensive
 * `direction` pin there wins over any `dir="auto"` wrapper a cell may gain.
 */
@Component({
  imports: [
    AppImageComponent,
    EntityLinkComponent,
    ImagePreviewComponent,
    NgTemplateOutlet,
    TranslatePipe,
  ],
  selector: 'app-media-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-media-cell',
    '[class.app-media-cell--image-only]': "layout() === 'image'",
    '[class.app-media-cell--circle]': "shape() === 'circle'",
    '[class.app-media-cell--md]': "size() === 'md'",
    '[class.app-media-cell--initials]': '!visibleImage() && usesInitials()',
  },
  template: `
    @if (layout() !== 'text') {
      <span
        class="app-media-cell__media"
        [attr.aria-hidden]="layout() === 'image' || (preview() && visibleImage()) ? null : 'true'"
      >
        @if (visibleImage(); as url) {
          <ng-template #thumbnail>
            <img
              appImage
              class="app-media-cell__image"
              [src]="url"
              [appImageSources]="imageSources()"
              [appImageSizes]="thumbnailSizes()"
              alt=""
              (appImageFailed)="markFailed(url)"
            />
          </ng-template>
          @if (preview()) {
            <button
              [appImagePreview]="url"
              [imagePreviewHover]="true"
              [imagePreviewLabel]="name()"
              [imagePreviewSources]="imageSources()"
            >
              <ng-container [ngTemplateOutlet]="thumbnail" />
            </button>
          } @else {
            <ng-container [ngTemplateOutlet]="thumbnail" />
          }
        } @else {
          <ng-template #placeholder>
            @if (usesInitials()) {
              <!-- Keep the decorative initials out of tooltip, assistive and copied text. -->
              <span class="app-media-cell__initials" [attr.data-initials]="initials()"></span>
            } @else {
              <i [class]="'app-media-cell__icon ' + icon()"></i>
            }
          </ng-template>
          @if (layout() === 'image') {
            <span role="img" [attr.aria-label]="'imagePreview.empty' | translate">
              <ng-container [ngTemplateOutlet]="placeholder" />
            </span>
          } @else {
            <ng-container [ngTemplateOutlet]="placeholder" />
          }
        }
      </span>
    }
    @if (layout() !== 'image') {
      <span class="app-media-cell__text">
        <span class="app-media-cell__title">
          @if (reference(); as target) {
            <app-entity-link
              class="app-media-cell__name"
              [type]="target.type"
              [id]="target.id"
              [name]="name() ?? ''"
            />
          } @else {
            <span class="app-media-cell__name" [title]="name() ?? ''"><bdi>{{ name() }}</bdi></span>
          }
          <ng-content />
        </span>
        @if (subtitle(); as supportingText) {
          <span class="app-media-cell__subtitle" [title]="supportingText"><bdi>{{ supportingText }}</bdi></span>
        }
      </span>
    }
  `,
})
export class MediaCellComponent {
  readonly name = input.required<string | null | undefined>();
  readonly layout = input<'identity' | 'image' | 'text'>('identity');
  readonly preview = input(false);
  readonly reference = input<EntityReference>();
  readonly subtitle = input<string | null | undefined>('');
  readonly imageSources = input<readonly ImageSource[]>();
  readonly imageUrl = input<string | null | undefined>(null);
  /** `circle` for people, `rounded` (square) for products, brands, vendors… */
  readonly shape = input<MediaCellShape>('rounded');
  readonly size = input<MediaCellSize>('sm');
  /** Defaults to initials for circles and to {@link icon} otherwise. */
  readonly fallback = input<MediaCellFallback | null>(null);
  /** Remix icon class shown when there is no usable image. */
  readonly icon = input('ri-image-line');

  /** The last URL that failed; a new URL gets a fresh attempt. */
  private readonly failedUrl = signal<string | null>(null);

  readonly visibleImage = computed(() => {
    const url = this.imageUrl()?.trim();
    return url && url !== this.failedUrl() ? url : null;
  });
  readonly usesInitials = computed(
    () => (this.fallback() ?? (this.shape() === 'circle' ? 'initials' : 'icon')) === 'initials',
  );
  readonly thumbnailSizes = computed(() => {
    if (this.layout() === 'image') return '44px';
    return this.size() === 'md' ? '48px' : '40px';
  });
  readonly initials = computed(() => personInitials(this.name()));

  markFailed(url: string): void {
    this.failedUrl.set(url);
  }
}
