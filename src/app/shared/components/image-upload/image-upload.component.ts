import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/** Selection only: validation and the existing upload transport stay with the form. */
@Component({
  imports: [ImagePreviewComponent, AppImageComponent],
  selector: 'app-image-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="image-upload"
      [class.is-dragging]="dragging()"
      (dragover)="dragOver($event)"
      (dragleave)="dragging.set(false)"
      (drop)="drop($event)"
    >
      @if (previews().length) {
        <div class="image-upload__previews" [class.is-single]="!multiple()">
          @for (preview of previews(); track preview.url; let index = $index) {
            <figure>
              <button [appImagePreview]="preview.url">
                <img appImage appImagePlaceholder [src]="preview.url" alt="" />
              </button>
              <button
                type="button"
                class="image-upload__remove"
                [disabled]="disabled()"
                [attr.aria-label]="removeLabel()"
                (click)="removed.emit(index)"
              >
                <i class="ri-close-line" aria-hidden="true"></i>
              </button>
            </figure>
          }
        </div>
      }
      <label class="image-upload__picker" [class.is-disabled]="disabled() || selectionDisabled()">
        <input
          #picker
          type="file"
          [accept]="accept()"
          [multiple]="multiple()"
          [disabled]="disabled() || selectionDisabled()"
          [attr.data-testid]="testId()"
          [attr.aria-label]="label()"
          (change)="select(picker)"
        />
        <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
        <span>{{ !multiple() && previews().length ? replaceLabel() : label() }}</span>
        <span class="image-upload__hint">{{ hint() }}</span>
      </label>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .image-upload {
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background: var(--appRaisedSurfaceColor);
      padding: var(--appSpace4);
    }
    .image-upload.is-dragging {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
    }
    .image-upload__picker {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--appSpace2);
      padding: var(--appSpace6) var(--appSpace3);
      min-block-size: var(--appTouchTarget);
      border-radius: var(--appRadiusControl);
      color: var(--appTextColor);
      text-align: center;
      cursor: pointer;
    }
    .image-upload__picker:hover {
      background: var(--appHoverSurfaceColor);
    }
    .image-upload__picker:focus-within {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
    }
    .image-upload__picker > i {
      font-size: var(--appSpace5);
      color: var(--appMutedTextColor);
    }
    .image-upload__picker input {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      opacity: 0;
      cursor: pointer;
    }
    .image-upload__hint {
      color: var(--appMutedTextColor);
      font-size: var(--appTextSmall);
    }
    .is-disabled {
      opacity: 0.55;
      cursor: default;
    }
    .image-upload__previews {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(calc(var(--appSpace6) * 4), 1fr));
      gap: var(--appSpace2);
    }
    .image-upload__previews.is-single {
      grid-template-columns: minmax(0, 1fr);
    }
    figure {
      position: relative;
      margin: 0;
      min-inline-size: 0;
    }
    img {
      display: block;
      inline-size: 100%;
      block-size: calc(var(--appSpace8) * 4);
      object-fit: contain;
      border-radius: var(--appRadiusControl);
    }
    .image-upload__remove {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: 0;
      display: grid;
      place-items: center;
      inline-size: var(--appTouchTarget);
      block-size: var(--appTouchTarget);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      background: var(--appSurfaceColor);
      color: var(--appTextColor);
      cursor: pointer;
    }
    .image-upload__remove:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
    }
  `,
})
export class ImageUploadComponent {
  readonly multiple = input(false);
  readonly disabled = input(false);
  readonly selectionDisabled = input(false);
  readonly accept = input('image/jpeg,image/png,image/jpg,image/webp');
  readonly previews = input<readonly { url: string }[]>([]);
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly replaceLabel = input.required<string>();
  readonly removeLabel = input.required<string>();
  readonly testId = input('');
  readonly filesSelected = output<readonly File[]>();
  readonly removed = output<number>();
  readonly dragging = signal(false);

  select(picker: HTMLInputElement): void {
    this.emitFiles(Array.from(picker.files ?? []));
    picker.value = '';
  }

  dragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled() && !this.selectionDisabled()) this.dragging.set(true);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.emitFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  private emitFiles(files: readonly File[]): void {
    if (!this.disabled() && !this.selectionDisabled() && files.length)
      this.filesSelected.emit(this.multiple() ? files : files.slice(0, 1));
  }
}
