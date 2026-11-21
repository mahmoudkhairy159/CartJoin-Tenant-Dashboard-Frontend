import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { personInitials } from '@shared/utils/person-initials';

export type MediaCellShape = 'circle' | 'rounded';
export type MediaCellSize = 'sm' | 'md';
export type MediaCellFallback = 'initials' | 'icon';

/**
 * Image + name (+ muted subtitle) composition for table cells, stacked mobile
 * cards and pickers. The media slot is ALWAYS rendered at a fixed size — with
 * the image, or initials/an icon when there is none or it fails to load — so
 * every row's name starts on the same inline edge.
 *
 * The media comes first in the DOM, so it sits at the inline-start: left in
 * English, right in Arabic. Layout rules are global (`.app-media-cell` in
 * `styles/_tables.scss`) so plain markup can reuse them and so the defensive
 * `direction` pin there wins over any `dir="auto"` wrapper a cell may gain.
 */
@Component({
  imports: [AppImageComponent, EntityLinkComponent, ImagePreviewComponent, NgTemplateOutlet],
  selector: 'app-media-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-media-cell',
    '[class.app-media-cell--circle]': "shape() === 'circle'",
    '[class.app-media-cell--md]': "size() === 'md'",
    '[class.app-media-cell--initials]': '!visibleImage() && usesInitials()',
  },
  template: `
    <span class="app-media-cell__media" [attr.aria-hidden]="preview() && visibleImage() ? null : 'true'">
      @if (visibleImage(); as url) {
        <ng-template #thumbnail>
        <img
          appImage
          class="app-media-cell__image"
          [src]="url"
          [appImageSources]="imageSources()"
          [appImageSizes]="size() === 'sm' ? '36px' : '42px'"
          alt=""
          (appImageFailed)="markFailed(url)"
        />
        </ng-template>
        @if (preview()) {
          <button [appImagePreview]="url" [imagePreviewLabel]="name()">
            <ng-container [ngTemplateOutlet]="thumbnail" />
          </button>
        } @else {
          <ng-container [ngTemplateOutlet]="thumbnail" />
        }
      } @else if (usesInitials()) {
        <!-- Drawn from the attribute so the letters never leak into the
             cell's text (entity-link tooltips, screen readers, copy). -->
        <span class="app-media-cell__initials" [attr.data-initials]="initials()"></span>
      } @else {
        <i [class]="'app-media-cell__icon ' + icon()"></i>
      }
    </span>
    <span class="app-media-cell__text">
      <span class="app-media-cell__title">
        @if (reference(); as target) {
          <app-entity-link class="app-media-cell__name" [type]="target.type" [id]="target.id" [name]="name() ?? ''" />
        } @else {
          <bdi class="app-media-cell__name" [title]="name() ?? ''">{{ name() }}</bdi>
        }
        <ng-content />
      </span>
      @if (subtitle(); as supportingText) {
        <bdi class="app-media-cell__subtitle" [title]="supportingText">{{ supportingText }}</bdi>
      }
    </span>
  `,
})
export class MediaCellComponent {
  readonly name = input.required<string | null | undefined>();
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
  readonly initials = computed(() => personInitials(this.name()));

  markFailed(url: string): void {
    this.failedUrl.set(url);
  }
}
