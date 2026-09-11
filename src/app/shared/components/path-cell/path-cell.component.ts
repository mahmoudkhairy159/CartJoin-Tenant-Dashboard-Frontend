import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ToastService } from '@core/notifications/toast.service';

/**
 * A URL, path or slug rendered so it cannot be bidi-reordered.
 *
 * URLs are LTR technical strings. Inside an RTL paragraph the bidi algorithm
 * reorders their leading/trailing punctuation — `/old-shoes` renders as
 * `old-shoes/` — which is the single most likely visual bug on any screen that
 * shows tenant-authored paths in Arabic. `<bdi dir="ltr">` plus an explicit
 * `unicode-bidi: isolate` pins both the direction and the isolation, whatever
 * the app locale is.
 *
 * Optional copy-to-clipboard, because on a read-only oversight surface copying
 * the path into a browser tab is the only "action" that exists.
 *
 * Text, never `innerHTML`: these values are tenant-authored free input.
 */
@Component({
  selector: 'app-path-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTooltipModule],
  template: `
    <span class="app-path-cell">
      <bdi dir="ltr" class="app-path-cell__value" [class.app-path-cell__value--muted]="isEmpty()">{{
        display()
      }}</bdi>

      @if (copyable() && !isEmpty()) {
        <button
          type="button"
          class="app-path-cell__copy"
          data-testid="path-cell-copy"
          [attr.aria-label]="copyLabel()"
          [matTooltip]="copied() ? copiedLabel() : copyLabel()"
          (click)="copy()"
        >
          <i [class]="copied() ? 'ri-check-line' : 'ri-file-copy-line'" aria-hidden="true"></i>
        </button>
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
      min-width: 0;
    }

    .app-path-cell {
      display: inline-flex;
      align-items: center;
      column-gap: 6px;
      min-width: 0;
      max-width: 100%;
    }

    /* The whole point of this component. The dir attribute alone is not
       enough — the isolate is what keeps neighbouring RTL runs from absorbing
       this value's leading and trailing punctuation. */
    .app-path-cell__value {
      unicode-bidi: isolate;
      direction: ltr;
      font-family: var(--app-path-font, ui-monospace, 'SFMono-Regular', 'Menlo', monospace);
      font-size: 13px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    .app-path-cell__value--muted {
      color: var(--paragraphColor);
      font-family: inherit;
    }

    .app-path-cell__copy {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      width: 26px;
      height: 26px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--paragraphColor);
      cursor: pointer;
      transition:
        background-color var(--app-motion-duration, 220ms) var(--app-motion-ease, ease),
        color var(--app-motion-duration, 220ms) var(--app-motion-ease, ease);
    }

    .app-path-cell__copy:hover,
    .app-path-cell__copy:focus-visible {
      color: var(--heraBlueColor);
      background: var(--appNeutralSoftColor);
    }

    .app-path-cell__copy:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 1px;
    }

    @media (prefers-reduced-motion: reduce) {
      .app-path-cell__copy {
        transition: none;
      }
    }
  `,
})
export class PathCellComponent {
  private readonly toast = inject(ToastService);

  readonly value = input<string | null | undefined>(null);
  /** Rendered (unmonospaced) when the value is absent. */
  readonly emptyLabel = input('—');
  readonly copyable = input(false);
  readonly copyLabel = input('Copy');
  readonly copiedLabel = input('Copied');
  /** Toast translation key announced after a successful copy. */
  readonly copiedMessage = input<string | null>(null);

  private readonly justCopied = signal(false);

  readonly isEmpty = computed(() => !this.value());
  readonly display = computed(() => this.value() || this.emptyLabel());
  readonly copied = this.justCopied.asReadonly();

  copy(): void {
    const text = this.value();
    if (!text) {
      return;
    }

    // Optional chained: `navigator.clipboard` is undefined on insecure origins
    // and in the jsdom test environment, and a missing clipboard must not
    // throw out of a click handler.
    void navigator.clipboard?.writeText(text);
    this.justCopied.set(true);

    const message = this.copiedMessage();
    if (message) {
      this.toast.success(message);
    }

    setTimeout(() => this.justCopied.set(false), 1600);
  }
}
