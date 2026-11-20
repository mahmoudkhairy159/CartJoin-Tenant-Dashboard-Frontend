import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ContentBlockType } from '@domain/enums/content-block-type';

/** Which representation of the body the operator is looking at. */
export type ContentViewerMode = 'source' | 'rendered';

/**
 * Read-only viewer for **tenant-authored body content on a moderation surface**.
 *
 * This is not a generic rich-text renderer and it is emphatically **not an
 * editor** — the platform admin guard has no CMS write route
 * (`Modules/Cms/routes/tenant-api.php`). The content it displays is, by
 * definition of the screen it appears on, *suspected of being policy-violating*,
 * possibly hostile, and authored by a **different tenant** than the operator
 * reading it. That drives every decision here:
 *
 * 1. **Rendered preview is the primary view.** A moderator's first question is
 *    "what does shoppers' page look like?", so the sandboxed frame renders by
 *    default. The raw `<pre>` source — Angular-escaped byte for byte — stays
 *    one click away for auditing the actual markup.
 * 2. **`[innerHTML]` is never used, with or without `DomSanitizer`.** §4.3 of
 *    the master plan lists "no `innerHTML` of server content" as one of the
 *    three mitigations for the token-in-`localStorage` exposure
 *    (`frontend-implementation-plan.md:386-388`). Nothing in this component
 *    binds `innerHTML`, and nothing string-interpolates content into a
 *    template.
 * 3. **The rendered preview is a fully sandboxed `<iframe srcdoc>`.** The
 *    `sandbox` attribute is present and **empty** — the tightest possible value.
 *    cms-moderation.md Constraint 7 suggests `sandbox="allow-same-origin"`, but
 *    nothing here ever reaches into the frame's document, so same-origin buys
 *    no capability while it *would* place the tenant's markup in the admin
 *    origin — one future `allow-scripts` away from reading the session. An
 *    empty sandbox gives the frame an opaque origin with scripts, forms,
 *    top-level navigation, popups and plugins all denied. Angular additionally
 *    sanitizes the bound `srcdoc` as `SecurityContext.HTML`, so a `<script>` or
 *    an `onerror=` never reaches the frame in the first place: two independent
 *    barriers, neither relied on alone.
 * 4. **`type` chooses a renderer; it never gates escaping.** The column is
 *    tenant-set (`ContentBlockType.php:13-19`) and nothing guarantees a
 *    `TEXT` block is markup-free, so escaping is unconditional.
 *
 * `dir` follows **the locale of the translation being displayed**, not the app
 * locale — a moderator running the UI in English must be able to read an Arabic
 * body correctly — and the container is `unicode-bidi: isolate` so RTL content
 * cannot reorder the surrounding LTR chrome.
 */
@Component({
  selector: 'app-content-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <section class="content-viewer" [attr.data-testid]="testId() || null">
      <header class="content-viewer__toolbar">
        <p class="content-viewer__note mb-0">
          @switch (type()) {
            @case (blockType.TEXT) {
              {{ 'contentViewer.notes.text' | translate }}
            }
            @case (blockType.MARKDOWN) {
              <!--
                No markdown dependency exists in package.json and this feature
                does not add one: pulling a parser in to render untrusted
                third-party markdown would add an HTML pass-through surface for
                one read-only screen. The source is shown verbatim instead, and
                the note says so rather than pretending it rendered.
              -->
              {{ 'contentViewer.notes.markdown' | translate }}
            }
            @default {
              {{ 'contentViewer.notes.html' | translate }}
            }
          }
        </p>

        @if (canPreview()) {
          <div
            class="content-viewer__modes"
            role="group"
            [attr.aria-label]="'contentViewer.modes.label' | translate"
          >
            <button
              type="button"
              class="content-viewer__mode"
              data-testid="content-viewer-source"
              [class.is-active]="mode() === 'source'"
              [attr.aria-pressed]="mode() === 'source'"
              (click)="setMode('source')"
            >
              <i class="ri-code-s-slash-line" aria-hidden="true"></i>
              <span>{{ 'contentViewer.modes.source' | translate }}</span>
            </button>
            <button
              type="button"
              class="content-viewer__mode"
              data-testid="content-viewer-rendered"
              [class.is-active]="mode() === 'rendered'"
              [attr.aria-pressed]="mode() === 'rendered'"
              (click)="setMode('rendered')"
            >
              <i class="ri-eye-line" aria-hidden="true"></i>
              <span>{{ 'contentViewer.modes.rendered' | translate }}</span>
            </button>
          </div>
        }
      </header>

      @if (isEmpty()) {
        <p class="content-viewer__empty mb-0" data-testid="content-viewer-empty">
          {{ 'contentViewer.empty' | translate }}
        </p>
      } @else if (activeMode() === 'rendered') {
        <!--
          The sandbox attribute is deliberately EMPTY (opaque origin; no scripts, forms,
          top-level navigation, popups or plugins) and static, because Angular
          forbids binding it. srcdoc is a property binding, so Angular
          sanitizes it as HTML before the frame ever sees it.
        -->
        <iframe
          class="content-viewer__frame"
          data-testid="content-viewer-frame"
          sandbox
          referrerpolicy="no-referrer"
          loading="lazy"
          [title]="'contentViewer.modes.rendered' | translate"
          [srcdoc]="frameDocument()"
        ></iframe>
      } @else {
        <!--
          Plain interpolation inside <pre>. Angular escapes it; markup in the
          body becomes visible text, never DOM. The dir attribute follows the
          content's own locale, not the operator's UI language.
        -->
        <pre
          class="content-viewer__source"
          data-testid="content-viewer-source-body"
          [attr.dir]="dir()"
          [attr.lang]="locale() || null"
          >{{ content() }}</pre>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .content-viewer {
      /* Isolate first: an RTL body must never reorder the LTR chrome around it. */
      unicode-bidi: isolate;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
      background-color: var(--appMutedSurfaceColor);
      overflow: hidden;
    }

    .content-viewer__toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-block-end: 1px solid var(--appBorderColor);
      background-color: var(--appSurfaceColor);
    }

    .content-viewer__note {
      font-size: var(--cj-text-sm);
      color: var(--paragraphColor);
      min-width: 0;
    }

    .content-viewer__modes {
      display: inline-flex;
      gap: 6px;
    }

    /* Same bordered-pill recipe the filter toolbar uses, so the toggle reads as
       part of the existing control family rather than a competing CTA. */
    .content-viewer__mode {
      display: inline-flex;
      align-items: center;
      column-gap: 6px;
      padding-block: 6px;
      padding-inline: 12px;
      background-color: var(--appSurfaceColor);
      border: 1px solid var(--appSubtleBorderColor);
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      transition:
        background-color var(--app-motion-duration) var(--app-motion-ease),
        color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease);
    }

    .content-viewer__mode:hover,
    .content-viewer__mode:focus-visible {
      color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    .content-viewer__mode:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
    }

    .content-viewer__mode.is-active {
      color: var(--whiteColor);
      background-color: var(--heraBlueColor);
      border-color: var(--heraBlueColor);
    }

    .content-viewer__source {
      margin: 0;
      padding: 14px;
      max-block-size: 460px;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: var(--cj-text-sm);
      line-height: 1.7;
      color: var(--appHeadingColor);
      background: transparent;
    }

    .content-viewer__frame {
      display: block;
      inline-size: 100%;
      block-size: 460px;
      border: 0;
      background-color: var(--cj-stone-0);
    }

    .content-viewer__empty {
      padding: 18px 14px;
      font-size: var(--cj-text-sm);
      color: var(--paragraphColor);
    }

    @media (prefers-reduced-motion: reduce) {
      .content-viewer__mode {
        transition: none;
      }
    }
  `,
})
export class ContentViewerComponent {
  /** Exposed for the template's `@switch`; the enum is generated, never inlined. */
  readonly blockType = ContentBlockType;

  readonly content = input<string | null>(null);
  /**
   * Defaults to `HTML` because a CMS page body has no `type` column at all —
   * `BaseCmsPageResource.php:28` emits `content` as rich text unconditionally.
   */
  readonly type = input<ContentBlockType | null>(ContentBlockType.HTML);
  /** The locale of the *translation being displayed*, not the UI locale. */
  readonly locale = input<string>('en');
  readonly testId = input<string | null>(null);

  // Preview is the primary view: moderators read rendered content by default
  // and flip to Source only when they need the raw tenant-authored markup.
  private readonly requestedMode = signal<ContentViewerMode>('rendered');

  readonly mode = this.requestedMode.asReadonly();

  /** Only markup has a meaningful rendered form; text and markdown do not. */
  readonly canPreview = computed(
    () => this.type() === ContentBlockType.HTML || this.type() === null,
  );

  /** A preview toggle left on while the type changes must not strand the view. */
  readonly activeMode = computed<ContentViewerMode>(() =>
    this.canPreview() ? this.requestedMode() : 'source',
  );

  readonly isEmpty = computed(() => (this.content() ?? '').trim().length === 0);

  /**
   * `rtl` for Arabic and the other RTL scripts the platform can carry, derived
   * from the *content's* locale tag rather than the operator's UI language.
   */
  readonly dir = computed<'ltr' | 'rtl'>(() => {
    const base = (this.locale() || '').toLowerCase().split(/[-_]/)[0] ?? '';
    return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr';
  });

  /**
   * The document handed to the sandboxed frame. `dir`/`lang` are set on a
   * wrapper element so RTL content lays out correctly inside the frame; the
   * body itself is inserted as-is and sanitized by Angular's `srcdoc` binding.
   *
   * The wrapper is built from fixed literals plus the content — the content is
   * never used to build an attribute value or a selector, so there is no
   * injection point in this concatenation beyond the body Angular sanitizes.
   */
  readonly frameDocument = computed(
    () =>
      `<div dir="${this.dir()}" style="font: 14px/1.7 sans-serif; margin: 12px">${
        this.content() ?? ''
      }</div>`,
  );

  setMode(mode: ContentViewerMode): void {
    this.requestedMode.set(mode);
  }
}

/** ISO-639-1 codes whose scripts are right-to-left; `ar` is the one this platform ships. */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);
