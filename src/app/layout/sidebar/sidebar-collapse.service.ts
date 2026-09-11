import { Injectable, signal } from '@angular/core';

/**
 * Ported behavior of Tagus's `ToggleService` (`common/header/toggle.service.ts`):
 * the burger in the sidebar and in the header both flip one shared state that
 * collapses the sidebar to a rail and pulls the content column wide
 * (`.sidebar-area.active` / `.main-content.active` in the ported `_sidebar.scss`).
 * Reimplemented as a signal; unlike Tagus we deliberately do not persist it —
 * the persisted "no sidebar" variant is the customizer's hide-sidebar toggle.
 */
@Injectable({ providedIn: 'root' })
export class SidebarCollapseService {
  private readonly collapsedSignal = signal(false);

  readonly collapsed = this.collapsedSignal.asReadonly();

  toggle(): void {
    this.collapsedSignal.update((value) => !value);
  }
}
