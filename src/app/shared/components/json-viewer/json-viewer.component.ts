import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Collapsible read-only viewer for the untyped JSON blobs the finance surface
 * returns — commission `resolution_trace` / `base_components` / `metadata`,
 * loyalty risk-alert `evidence`, wallet reconciliation-case payloads.
 *
 * Deliberately schema-free: those payloads are free-form and, on the raw-model
 * endpoints, coupled to the database rather than to a Resource, so the only
 * safe rendering is a generic one that tolerates any key set (loyalty.md
 * Constraint 8). Scalars at the top level render as labelled rows; anything
 * deeper falls back to pretty-printed JSON.
 *
 * `labels` maps a backend snake_case key to translated copy where the feature
 * knows the key; unknown keys render humanized rather than raw, and never throw.
 */
export interface JsonViewerRow {
  key: string;
  label: string;
  value: string;
}

@Component({
  selector: 'app-json-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <section class="app-json-viewer">
      <button
        type="button"
        class="app-json-viewer__toggle bg-transparent border-none p-0"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="panelId"
        (click)="toggle()"
      >
        <i
          class="ri-arrow-right-s-line app-json-viewer__caret"
          [class.is-open]="expanded()"
          aria-hidden="true"
        ></i>
        <span>{{ title() }}</span>
        <span class="gray-color app-json-viewer__count">({{ rows().length }})</span>
      </button>

      @if (expanded()) {
        <div [id]="panelId" class="app-json-viewer__panel">
          @if (rows().length > 0) {
            <dl class="tagus-dl app-json-viewer__rows">
              @for (row of rows(); track row.key) {
                <div>
                  <dt class="fw-medium">{{ row.label }}</dt>
                  <dd class="gray-color">
                    <bdi dir="auto">{{ row.value }}</bdi>
                  </dd>
                </div>
              }
            </dl>
          } @else if (raw()) {
            <pre class="app-json-viewer__raw" dir="ltr">{{ raw() }}</pre>
          } @else {
            <p class="gray-color mb-0">{{ 'table.empty' | translate }}</p>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .app-json-viewer__toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--appHeadingColor);
      font-weight: 500;
      cursor: pointer;
    }

    .app-json-viewer__caret {
      transition: transform var(--app-motion-duration) var(--app-motion-ease);
    }

    /* Logical rotation: the caret opens toward the reading direction. */
    .app-json-viewer__caret.is-open {
      transform: rotate(90deg);
    }

    :host-context([dir='rtl']) .app-json-viewer__caret {
      transform: rotate(180deg);
    }

    :host-context([dir='rtl']) .app-json-viewer__caret.is-open {
      transform: rotate(90deg);
    }

    @media (prefers-reduced-motion: reduce) {
      .app-json-viewer__caret {
        transition: none;
      }
    }

    .app-json-viewer__panel {
      margin-block-start: 12px;
    }

    .app-json-viewer__raw {
      margin-bottom: 0;
      max-height: 320px;
      overflow: auto;
      padding: 12px;
      border-radius: 8px;
      background-color: var(--whiteColor, var(--appOnPrimaryColor));
      border: 1px solid var(--appBorderColor);
      font-size: var(--cj-text-xs);
      white-space: pre-wrap;
      word-break: break-word;
    }
  `,
})
export class JsonViewerComponent {
  readonly title = input.required<string>();
  readonly data = input<unknown>(null);
  /** Backend key → translated label, for the keys the feature recognises. */
  readonly labels = input<Readonly<Record<string, string>>>({});
  readonly initiallyExpanded = input(false);

  readonly panelId = `app-json-viewer-${Math.random().toString(36).slice(2, 9)}`;

  private readonly manuallyExpanded = signal<boolean | null>(null);
  readonly expanded = computed(() => this.manuallyExpanded() ?? this.initiallyExpanded());

  /** Top-level scalar entries only; anything nested is left to `raw()`. */
  readonly rows = computed<readonly JsonViewerRow[]>(() => {
    const data = this.data();
    if (!isPlainObject(data)) {
      return [];
    }

    const labels = this.labels();
    return Object.entries(data)
      .filter(([, value]) => isScalar(value))
      .map(([key, value]) => ({
        key,
        label: labels[key] ?? humanize(key),
        value: value === null ? '—' : String(value),
      }));
  });

  /** Pretty-printed fallback for arrays, nested objects and non-objects. */
  readonly raw = computed<string | null>(() => {
    const data = this.data();
    if (data === null || data === undefined) {
      return null;
    }

    try {
      return JSON.stringify(data, null, 2);
    } catch {
      // Circular or otherwise unserializable payloads must not break the page.
      return null;
    }
  });

  toggle(): void {
    this.manuallyExpanded.set(!this.expanded());
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function humanize(key: string): string {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}
