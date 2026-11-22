import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { personInitials } from '@shared/utils/person-initials';
import { ADMIN_AVATAR_TYPES, validateAdminAvatar } from '@shared/validators/admin-auth.validators';

/** Rejects a file before an upload is attempted; returns an i18n key or `null`. */
export type AvatarFileValidator = (file: File) => string | null;

/** Matches {@link validateAdminAvatar}, the default validator. */
const DEFAULT_ACCEPT = [...ADMIN_AVATAR_TYPES, '.jpg', '.jpeg', '.png', '.svg'].join(',');

/**
 * Avatar picker for the profile form.
 *
 * Tagus's account screen pairs a circular preview with a bare
 * `<input type="file">`. That control cannot show what is about to be uploaded,
 * cannot be undone, and reports nothing until the server rejects it — so this
 * keeps Tagus's composition (round preview beside the control) and replaces the
 * input itself with a drop zone that previews the choice, names it, and runs
 * the same size/type checks the backend will run.
 */
@Component({
  selector: 'app-avatar-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImagePreviewComponent, AppImageComponent, TranslatePipe],
  template: `
    <div class="avatar-field">
      <div class="avatar-field__preview" [attr.data-layout]="previewLayout()">
        @if (previewUrl(); as url) {
          <button
            [appImagePreview]="url"
            [imagePreviewLabel]="
              previewLayout() === 'avatar' ? displayName() : (labelKey() | translate)
            "
          >
            <img appImage appImagePlaceholder [src]="url" alt="" />
          </button>
        } @else if (previewLayout() === 'avatar') {
          <span class="avatar-field__initials" aria-hidden="true">{{ initials() }}</span>
        } @else {
          <i class="ri-image-line avatar-field__placeholder" aria-hidden="true"></i>
        }
      </div>

      <div class="avatar-field__control">
        <label class="avatar-field__label" [attr.for]="inputId">
          {{ labelKey() | translate }}
        </label>

        <div
          class="avatar-field__drop"
          [class.is-dragging]="dragging()"
          [class.is-invalid]="error()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave($event)"
          (drop)="onDrop($event)"
        >
          <input
            [id]="inputId"
            type="file"
            class="avatar-field__input"
            [accept]="accept()"
            [disabled]="disabled()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [attr.aria-describedby]="describedBy()"
            (change)="onChange($event)"
          />

          <i class="ri-image-add-line" aria-hidden="true"></i>
          <p class="avatar-field__prompt">{{ 'profile.avatar.prompt' | translate }}</p>
          <p class="avatar-field__hint" [id]="hintId">{{ hintKey() | translate }}</p>
        </div>

        @if (selected(); as file) {
          <p class="avatar-field__file">
            <span class="avatar-field__file-name">{{ file.name }}</span>
            <span class="avatar-field__file-size">{{ readableSize(file.size) }}</span>
            <button type="button" class="avatar-field__remove" (click)="clear()">
              {{ 'profile.avatar.remove' | translate }}
            </button>
          </p>
        }

        @if (error(); as failure) {
          <p class="app-field-error" role="alert" [id]="errorId">{{ failure | translate }}</p>
        }
      </div>
    </div>
  `,
  styles: `
    .avatar-field {
      display: flex;
      align-items: flex-start;
      gap: 20px;
    }

    /* Tagus renders the profile photo as a 110px circle. */
    .avatar-field__preview {
      display: grid;
      width: 110px;
      height: 110px;
      flex: 0 0 auto;
      place-items: center;
      overflow: hidden;
      background: var(--heraBlueColor);
      border: 1px solid var(--appControlBorderColor);
      border-radius: 50%;
    }

    .avatar-field__preview img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .avatar-field__preview:is([data-layout='landscape'], [data-layout='icon']) {
      position: relative;
      inline-size: min(100%, var(--cj-space-24));
      block-size: auto;
      aspect-ratio: 3 / 2;
      border-radius: var(--appRadiusControl);
      background: var(--appMutedSurfaceColor);
    }

    .avatar-field__preview[data-layout='icon'] {
      aspect-ratio: 1;
    }

    .avatar-field__preview[data-layout='icon'] img {
      object-fit: contain;
    }

    .avatar-field__preview:is([data-layout='landscape'], [data-layout='icon']) button {
      position: absolute;
      inset: 0;
    }

    .avatar-field__placeholder {
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-2xl);
    }

    .avatar-field__initials {
      color: var(--whiteColor);
      font-size: var(--cj-text-2xl);
      font-weight: 500;
    }

    .avatar-field__control {
      display: grid;
      gap: 12px;
      flex: 1;
      min-width: 0;
    }

    .avatar-field__label {
      color: var(--paragraphColor);
      font-size: 0.9375rem;
      font-weight: 500;
    }

    /* Tagus input tokens: dashed var(--appControlBorderColor) border, 10px radius, hera blue focus. */
    .avatar-field__drop {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 20px 25px;
      text-align: center;
      background: transparent;
      border: 1px dashed var(--appControlBorderColor);
      border-radius: 12px;
      transition:
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background var(--app-motion-duration) var(--app-motion-ease);
    }

    .avatar-field__drop i {
      color: var(--heraBlueColor);
      font-size: var(--cj-text-2xl);
      line-height: 1;
    }

    /* The input covers the zone so the whole area is clickable and focusable. */
    .avatar-field__input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }

    .avatar-field__input:disabled {
      cursor: not-allowed;
    }

    .avatar-field__drop:has(.avatar-field__input:focus-visible),
    .avatar-field__drop.is-dragging {
      border-color: var(--heraBlueColor);
      background: var(--appMutedSurfaceColor);
    }

    .avatar-field__drop.is-invalid {
      border-color: var(--dangerColor);
    }

    .avatar-field__prompt {
      margin: 0;
      color: var(--blackColor);
      font-size: var(--cj-text-md);
      font-weight: 500;
    }

    .avatar-field__hint {
      margin: 0;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
    }

    .avatar-field__file {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      font-size: var(--cj-text-sm);
    }

    .avatar-field__file-name {
      overflow: hidden;
      color: var(--blackColor);
      font-weight: 500;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .avatar-field__file-size {
      color: var(--paragraphColor);
    }

    .avatar-field__remove {
      margin-inline-start: auto;
      padding: 0;
      color: var(--dangerColor);
      background: none;
      border: none;
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }

    .app-field-error {
      margin: 0;
      color: var(--dangerColor);
      font-size: var(--cj-text-sm);
    }

    :host-context(body.dark-theme) {
      .avatar-field__preview {
        border-color: var(--appControlBorderColor);
      }

      .avatar-field__drop {
        border-color: var(--appControlBorderColor);
      }

      .avatar-field__prompt,
      .avatar-field__file-name {
        color: var(--appHeadingColor);
      }
    }

    @media (max-width: 767px) {
      .avatar-field {
        flex-direction: column;
        align-items: center;
      }

      .avatar-field__control {
        width: 100%;
      }
    }
  `,
})
export class AvatarFieldComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly currentImageUrl = input<string | null>(null);
  readonly displayName = input('');
  readonly previewLayout = input<'avatar' | 'landscape' | 'icon'>('avatar');
  readonly disabled = input<boolean>(false);
  /** i18n key for the visible upload label. */
  readonly labelKey = input('profile.avatar.upload');
  /**
   * The client-side file checks to run. Defaults to the admin avatar rules;
   * resources with a different ceiling (the tenant logo allows 15,000 KB
   * where the avatar allows 5,000 KB) pass their own validator so the limit
   * can never be silently inherited from the wrong feature.
   */
  readonly validator = input<AvatarFileValidator>(validateAdminAvatar);
  /** i18n key for the hint under the drop zone. */
  readonly hintKey = input('profile.avatar.hint');
  /**
   * The file dialog's `accept` list. Must be kept in step with {@link validator}
   * — the users' avatar is the one resource that accepts `gif` and rejects
   * `svg`, so a hardcoded admin list would both hide a legal file type and
   * offer one the server rejects at 422.
   */
  readonly accept = input(DEFAULT_ACCEPT);

  /** Emits the validated file, or `null` when the choice is cleared. */
  readonly fileChange = output<File | null>();
  /** Emits a translation key when a file fails the client-side checks. */
  readonly validationChange = output<string | null>();

  readonly inputId = `avatar-${Math.random().toString(36).slice(2, 9)}`;
  readonly hintId = `${this.inputId}-hint`;
  readonly errorId = `${this.inputId}-error`;

  readonly selected = signal<File | null>(null);
  readonly error = signal<string | null>(null);
  readonly dragging = signal(false);

  /** The hint always; the error only while it is on screen. */
  readonly describedBy = computed(() =>
    [this.hintId, this.error() ? this.errorId : null].filter(Boolean).join(' '),
  );

  private readonly objectUrl = signal<string | null>(null);

  readonly previewUrl = computed(() => this.objectUrl() ?? this.currentImageUrl());

  readonly initials = computed(() => personInitials(this.displayName()));

  constructor() {
    this.destroyRef.onDestroy(() => this.revoke());
  }

  onChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.select(input.files?.[0] ?? null);
  }

  onDragOver(event: DragEvent): void {
    if (this.disabled()) {
      return;
    }

    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);

    if (this.disabled()) {
      return;
    }

    this.select(event.dataTransfer?.files?.[0] ?? null);
  }

  clear(): void {
    this.revoke();
    this.selected.set(null);
    this.error.set(null);
    this.fileChange.emit(null);
    this.validationChange.emit(null);
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  private select(file: File | null): void {
    this.revoke();

    if (!file) {
      this.clear();
      return;
    }

    const failure = this.validator()(file);
    if (failure) {
      this.selected.set(null);
      this.error.set(failure);
      this.fileChange.emit(null);
      this.validationChange.emit(failure);
      return;
    }

    this.selected.set(file);
    this.error.set(null);
    this.objectUrl.set(URL.createObjectURL(file));
    this.fileChange.emit(file);
    this.validationChange.emit(null);
  }

  private revoke(): void {
    const url = this.objectUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.objectUrl.set(null);
    }
  }
}
