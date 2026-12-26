import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** Desktop rail preference survives a visit to the mobile layout. Drawers always start closed. */
@Injectable({ providedIn: 'root' })
export class SidebarCollapseService {
  private readonly view = inject(DOCUMENT).defaultView;
  // Keep in sync with the off-canvas breakpoint in _sidebar.scss.
  private readonly drawerQuery = this.view?.matchMedia?.('(max-width: 1199.98px)');
  private readonly mobile = signal(
    this.drawerQuery?.matches ?? (this.view?.innerWidth ?? 1200) < 1200,
  );
  private readonly rail = signal(false);
  private readonly drawer = signal(false);

  readonly drawerViewport = this.mobile.asReadonly();
  readonly drawerOpen = this.drawer.asReadonly();
  readonly collapsed = computed(() => (this.mobile() ? this.drawer() : this.rail()));

  constructor() {
    const query = this.drawerQuery;
    if (!query) return;

    const onChange = (event: MediaQueryListEvent): void => {
      this.drawer.set(false);
      this.mobile.set(event.matches);
    };
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }

  toggle(): void {
    (this.mobile() ? this.drawer : this.rail).update((value) => !value);
  }

  close(): void {
    (this.mobile() ? this.drawer : this.rail).set(false);
  }
}
