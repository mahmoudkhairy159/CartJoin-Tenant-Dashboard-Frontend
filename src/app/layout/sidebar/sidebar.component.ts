import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

/**
 * A permission-filtered `NavItem` carrying the two things the template cannot
 * derive from the item alone: a `key` unique across the whole tree (labels
 * repeat — "Settings" appears under four different parents) so expansion state
 * survives a re-render, and every route beneath it so the group containing the
 * active page can open itself.
 */
interface NavNode {
  readonly key: string;
  readonly item: NavItem;
  readonly children: readonly NavNode[];
  readonly routes: readonly string[];
}

interface NavSection {
  readonly section: string;
  readonly nodes: readonly NavNode[];
}

/**
 * Tagus's sidebar (`common/sidebar/sidebar.component.html`) re-implemented
 * data-driven over `NavItem[]` with permission filtering (plan §8.3), instead
 * of the template's ~900 lines of hand-written nav markup. The DOM keeps
 * Tagus's structure — `.sidebar-area`, `.logo`, `.burger-menu`,
 * `.sidebar-menu` > `mat-accordion` with `.sub-title` section headings,
 * expansion panels for parents, `sidebar-menu-link` for leaf routes — so the
 * ported `_sidebar.scss` styles it as-is. Icons are Remix Icon classes; Tagus
 * mixes `flaticon-*` and `ri-*`, and the plan ships Remix Icon only.
 *
 * Sub-menus render through a **recursive** `ng-template`, so the tree nests as
 * deep as `NAV_ITEMS` does — Tagus's "Multi Level Menu" markup (a nested
 * `mat-accordion` inside `li.sidemenu-item`), which `_sidebar.scss` already
 * indents and dots one step further in at every level.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    A11yModule,
    AppImageComponent,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    MatExpansionModule,
    MatTooltipModule,
  ],
  host: {
    // Off-canvas on a phone means off-limits to the tab order and the
    // accessibility tree too; on desktop the rail stays reachable.
    '[attr.inert]': "offCanvas() ? '' : null",
    '(document:keydown.escape)': 'closeDrawer()',
  },
  template: `
    <aside
      class="sidebar-area bg-white box-shadow"
      [cdkTrapFocus]="drawerOpen()"
      [class.active]="collapse.collapsed()"
      [attr.role]="drawerOpen() ? 'dialog' : 'navigation'"
      [attr.aria-modal]="drawerOpen() ? 'true' : null"
      [attr.aria-label]="'nav.primary' | translate"
    >
      <div class="logo bg-white">
        <a routerLink="/dashboard" class="logo-link d-flex align-items-center">
          <img appImage loading="eager" class="logo-mark" src="cartjoin-mark.svg" width="30" height="30" alt="" />
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
      </div>
      <button
        type="button"
        #drawerToggle
        class="burger-menu"
        [class.active]="collapse.collapsed()"
        [attr.aria-pressed]="collapse.collapsed()"
        [attr.aria-label]="'nav.toggleSidebar' | translate"
        (click)="toggleSidebar()"
      >
        <span class="top-bar"></span>
        <span class="middle-bar"></span>
        <span class="bottom-bar"></span>
      </button>
      <div class="sidebar-scroll-area" [attr.role]="drawerOpen() ? 'navigation' : null">
        <div class="sidebar-inner">
          <div class="sidebar-menu" id="app-sidebar-navigation">
            @if (permissionsUnavailable()) {
              <p class="gray-color px-3" role="status">{{ 'auth.permissionsUnavailable' | translate }}</p>
            }
            <mat-accordion [displayMode]="'flat'">
              @for (group of navSections(); track group.section) {
                <span class="sub-title gray-color">{{ group.section | translate }}</span>
                @for (node of group.nodes; track node.key) {
                  @if (node.children.length) {
                    <mat-expansion-panel
                      [expanded]="isOpen(node)"
                      (opened)="setOpen(node, true)"
                      (closed)="setOpen(node, false)"
                    >
                      <mat-expansion-panel-header
                        [attr.title]="node.item.label | translate"
                        [attr.aria-label]="node.item.label | translate"
                        [matTooltip]="node.item.label | translate"
                        [matTooltipDisabled]="!collapse.collapsed() || drawerOpen()"
                        matTooltipPosition="after"
                      >
                        <mat-panel-title>
                          <i [class]="node.item.icon" aria-hidden="true"></i>
                          <span class="title">{{ node.item.label | translate }}</span>
                        </mat-panel-title>
                      </mat-expansion-panel-header>
                      <ng-container
                        [ngTemplateOutlet]="subMenu"
                        [ngTemplateOutletContext]="{ $implicit: node.children }"
                      />
                    </mat-expansion-panel>
                  } @else {
                    <a
                      class="sidebar-menu-link"
                      [attr.title]="node.item.label | translate"
                      [routerLink]="node.item.route"
                      routerLinkActive="active"
                      [routerLinkActiveOptions]="{ exact: true }"
                      #leafActive="routerLinkActive"
                      [attr.aria-current]="leafActive.isActive ? 'page' : null"
                      [attr.aria-label]="node.item.label | translate"
                      [matTooltip]="node.item.label | translate"
                      [matTooltipDisabled]="!collapse.collapsed() || drawerOpen()"
                      matTooltipPosition="after"
                    >
                      <i [class]="node.item.icon" aria-hidden="true"></i>
                      <span class="title">{{ node.item.label | translate }}</span>
                    </a>
                  }
                }
              }
            </mat-accordion>

            <!--
              Tagus's "Multi Level Menu" sub-tree, made recursive: a group
              nested inside a '.sidebar-sub-menu' is its own 'mat-accordion >
              mat-expansion-panel' in an '<li class="sidemenu-item">', which
              the ported '_sidebar.scss' already indents and dots one step
              further in. Recursion has no depth limit; 'NAV_ITEMS' keeps
              itself to three levels so the deepest row stays readable.
            -->
            <ng-template #subMenu let-nodes>
              <ul class="sidebar-sub-menu">
                @for (child of nodes; track child.key) {
                  <li class="sidemenu-item">
                    @if (child.children.length) {
                      <mat-accordion [displayMode]="'flat'">
                        <mat-expansion-panel
                          [expanded]="isOpen(child)"
                          (opened)="setOpen(child, true)"
                          (closed)="setOpen(child, false)"
                        >
                          <mat-expansion-panel-header
                            [attr.title]="child.item.label | translate"
                            [attr.aria-label]="child.item.label | translate"
                          >
                            <mat-panel-title
                              ><span class="title">{{
                                child.item.label | translate
                              }}</span></mat-panel-title
                            >
                          </mat-expansion-panel-header>
                          <ng-container
                            [ngTemplateOutlet]="subMenu"
                            [ngTemplateOutletContext]="{ $implicit: child.children }"
                          />
                        </mat-expansion-panel>
                      </mat-accordion>
                    } @else {
                      <a
                        class="sidemenu-link"
                        [attr.title]="child.item.label | translate"
                        [routerLink]="child.item.route"
                        routerLinkActive="active"
                        [routerLinkActiveOptions]="{ exact: true }"
                        #childActive="routerLinkActive"
                        [attr.aria-current]="childActive.isActive ? 'page' : null"
                      >
                        <span class="title">{{ child.item.label | translate }}</span>
                      </a>
                    }
                  </li>
                }
              </ul>
            </ng-template>
          </div>
        </div>
      </div>
    </aside>
    @if (drawerOpen()) {
      <div class="sidebar-scrim" aria-hidden="true" (click)="closeDrawer()"></div>
    }
  `,
  styles: `
    /* ngx-scrollbar replacement: plain scrolling area over the fixed logo. */
    .sidebar-scroll-area {
      height: 100vh;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .logo-link {
      gap: 10px;
      min-width: 0;
    }

    .logo-mark {
      flex: 0 0 auto;
      margin: 0 !important;
    }

    /*
     * Keep the wordmark on one line like English "CartJoin Admin". Arabic
     * glyphs are wider at 24px, so slightly tighten size/leading in RTL and
     * align to the writing-mode start edge (right in Arabic).
     */
    .logo-text {
      font-family: var(--appFontDisplay);
      font-weight: 500;
      flex: 1 1 auto;
      min-width: 0;
      margin: 0 !important;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: start;
      line-height: 1.25;
    }

    :host-context([dir='rtl']) .logo-text,
    :host-context(.rtl-enabled) .logo-text {
      font-size: var(--cj-text-xl);
      letter-spacing: 0;
    }

    .burger-menu {
      padding: 0;
      background: none;
      border: none;
      cursor: pointer;
    }

    /*
     * Mobile drawer backdrop: sits just under the sidebar (z-index 222 in
     * _sidebar.scss) and above the content column. Only rendered while the
     * drawer is open below 1200px, so no desktop rule is needed. The global
     * reduced-motion rule in _motion.scss zeroes the fade.
     */
    @keyframes app-scrim-fade {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }

    .sidebar-scrim {
      position: fixed;
      inset: 0;
      z-index: 221;
      background-color: var(--appScrimColor);
      animation: app-scrim-fade var(--app-motion-duration) var(--app-motion-ease);
    }

    @media (prefers-reduced-motion: reduce) {
      .sidebar-scrim {
        animation: none;
      }
    }
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsUnavailable = computed(() =>
    !this.permissions.isAuthoritative(this.session.tenantAdmin()?.role),
  );
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly drawerToggle = viewChild<ElementRef<HTMLButtonElement>>('drawerToggle');

  /**
   * Panels the operator opened or closed by hand since the last navigation.
   * A manual entry wins over the auto-expanded chain, so closing the group
   * you are currently inside stays closed — until you navigate, when the
   * chain to the new page takes over again.
   */
  private readonly manualSignal = signal<ReadonlyMap<string, boolean>>(new Map());

  private readonly url = signal(this.router.url);

  /**
   * Tagus takes the sidebar off-canvas below 1200px (`_sidebar.scss`), where
   * `.sidebar-area.active` becomes the open drawer. Feature-detected because
   * jsdom ships no `matchMedia`.
   */
  private readonly mobileQuery = this.matchMobile();
  private readonly isMobile = signal(this.mobileQuery?.matches ?? false);

  /** The drawer is open on a phone: show the scrim, close on Escape and on navigation. */
  readonly drawerOpen = computed(() => this.isMobile() && this.collapse.collapsed());

  /** The drawer is tucked away on a phone: inert. Always `false` on desktop. */
  readonly offCanvas = computed(() => this.isMobile() && !this.collapse.collapsed());

  /** The permission-filtered tree, keyed by path and carrying descendant routes. */
  readonly visibleNodes = computed(() => this.items().flatMap((item) => this.toNode(item, '')));

  /** Consecutive permission-filtered items grouped under their Tagus `.sub-title`. */
  readonly navSections = computed<readonly NavSection[]>(() => {
    const sections: NavSection[] = [];

    for (const node of this.visibleNodes()) {
      const label = node.item.section ?? '';
      const current = sections[sections.length - 1];

      if (current && current.section === label) {
        sections[sections.length - 1] = { section: label, nodes: [...current.nodes, node] };
      } else {
        sections.push({ section: label, nodes: [node] });
      }
    }

    return sections.filter((section) => section.section !== '' || sections.length === 1);
  });

  /**
   * Every ancestor of the active route, not just its immediate parent — with
   * a three-level tree, opening only the parent leaves the active page hidden
   * inside a collapsed grandparent (Tagus marks the whole chain `.active`).
   *
   * Derived rather than snapshotted, so it is correct on first render however
   * late `items` or the session arrive.
   */
  private readonly autoExpanded = computed<ReadonlySet<string>>(() => {
    const url = this.url();
    const expanded = new Set<string>();

    const walk = (nodes: readonly NavNode[]): void => {
      for (const node of nodes) {
        if (node.children.length && node.routes.some((route) => url.startsWith(route))) {
          expanded.add(node.key);
          walk(node.children);
        }
      }
    };

    walk(this.visibleNodes());
    return expanded;
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.drawerOpen()) {
        this.drawerToggle()?.nativeElement.focus();
      }
    });

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        // A new page owns the open chain again: drop the manual overrides.
        this.manualSignal.set(new Map());
        this.url.set(event.urlAfterRedirects);
        // A tap on a drawer link should reveal the page it navigated to.
        if (this.mobileQuery?.matches) {
          this.collapse.close();
        }
      }
    });

    if (this.mobileQuery) {
      const query = this.mobileQuery;
      const onChange = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
      query.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  toggleSidebar(): void {
    if (this.drawerOpen()) {
      this.closeDrawer();
    } else {
      this.collapse.toggle();
    }
  }

  /** Escape and the drawer controls return focus to the header toggle. */
  closeDrawer(): void {
    if (!this.drawerOpen()) return;

    this.collapse.close();
    afterNextRender(
      () => this.document.getElementById('header-sidebar-toggle')?.focus(),
      { injector: this.injector },
    );
  }

  isOpen(node: NavNode): boolean {
    return this.manualSignal().get(node.key) ?? this.autoExpanded().has(node.key);
  }

  setOpen(node: NavNode, open: boolean): void {
    this.manualSignal.update((current) => new Map(current).set(node.key, open));
  }

  private matchMobile(): MediaQueryList | null {
    const view = this.document.defaultView;
    return typeof view?.matchMedia === 'function' ? view.matchMedia('(max-width: 1199px)') : null;
  }

  /**
   * Permission-filters one branch and wraps what survives in a `NavNode`.
   * A group is dropped entirely when every descendant is denied, so a role
   * holding one key inside a sub-group never meets an empty accordion.
   */
  private toNode(item: NavItem, parentKey: string): readonly NavNode[] {
    const key = `${parentKey}/${item.label}`;

    if (item.children?.length) {
      const children = item.children.flatMap((child) => this.toNode(child, key));
      if (!children.length) {
        return [];
      }
      return [{ key, item, children, routes: children.flatMap((child) => child.routes) }];
    }

    const role = this.session.tenantAdmin()?.role ?? null;
    if (!this.permissions.hasAny(role, item.permission)) {
      return [];
    }

    return [{ key, item, children: [], routes: item.route ? [item.route] : [] }];
  }
}
