import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

/** The `<main tabindex="-1">` the dashboard layout renders around `<router-outlet>`. */
export const MAIN_CONTENT_ID = 'app-main-content';

/**
 * Moves keyboard and screen-reader focus to the main landmark after each page
 * change and announces the new document title. Without this, a sidebar link
 * leaves focus on the link that was clicked, so assistive technology never
 * hears that the page changed.
 *
 * Query-only navigations are skipped: list filters, paging and sorting live in
 * the URL query, and stealing focus from a filter field on every keystroke
 * would make the lists unusable. The very first navigation is skipped too —
 * on load the browser already starts at the top of the document.
 */
@Injectable({ providedIn: 'root' })
export class RouteFocusService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private readonly announcementSignal = signal('');
  private previousPath: string | null = null;
  private started = false;

  /** Text for the layout's polite live region; the resolved title of the current page. */
  readonly announcement = this.announcementSignal.asReadonly();

  /** Idempotent — the layout calls it once, but a second caller does no harm. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.onNavigationEnd(event.urlAfterRedirects);
      }
    });
  }

  private onNavigationEnd(url: string): void {
    const path = pathOf(url);
    const previous = this.previousPath;
    this.previousPath = path;

    if (previous === null || previous === path) {
      return;
    }

    this.document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
    this.announcementSignal.set(this.document.title);
  }
}

/** `/orders?page=2#top` → `/orders`. */
function pathOf(url: string): string {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}
