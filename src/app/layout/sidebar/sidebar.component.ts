import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { CdkTrapFocus } from '@angular/cdk/a11y';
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
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { MAIN_CONTENT_ID } from '@core/a11y/route-focus.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

/** Path keys distinguish repeated labels at different levels of the filtered tree. */
interface NavNode {
  readonly key: string;
  readonly item: NavItem;
  readonly children: readonly NavNode[];
}

interface NavSection {
  readonly section: string;
  readonly nodes: readonly NavNode[];
}

/**
 * Tagus navigation with permission-filtered sections and recursive Material
 * expansion panels. The same tree serves the desktop rail and the drawer.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    CdkTrapFocus,
    AppImageComponent,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    MatExpansionModule,
    MatTooltipModule,
  ],
  host: {
    '[attr.inert]': "collapse.drawerViewport() && !collapse.drawerOpen() ? '' : null",
    '(document:keydown.escape)': 'closeDrawer($event)',
  },
  template: `
    <div
      class="sidebar-scrim"
      [class.visible]="collapse.drawerOpen()"
      aria-hidden="true"
      (click)="closeDrawer()"
    ></div>

    <div
      id="app-sidebar-panel"
      class="sidebar-area"
      tabindex="-1"
      [cdkTrapFocus]="collapse.drawerOpen()"
      [class.active]="collapse.collapsed()"
      [attr.role]="collapse.drawerOpen() ? 'dialog' : null"
      [attr.aria-modal]="collapse.drawerOpen() ? 'true' : null"
      [attr.aria-label]="collapse.drawerOpen() ? ('nav.primary' | translate) : null"
    >
      <div class="logo">
        <a routerLink="/dashboard" class="logo-link" [attr.aria-label]="'nav.brand' | translate">
          <img
            appImage
            loading="eager"
            class="logo-mark"
            src="cartjoin-mark.svg"
            width="30"
            height="30"
            alt=""
          />
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
        <button
          type="button"
          #drawerToggle
          class="sidebar-close"
          [hidden]="!collapse.collapsed()"
          [attr.aria-label]="
            (collapse.drawerOpen() ? 'actions.close' : 'nav.toggleSidebar') | translate
          "
          (click)="closeSidebar()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      </div>

      <nav class="sidebar-menu sidebar-scroll-area" [attr.aria-label]="'nav.primary' | translate">
        @if (permissionsUnavailable()) {
          <p class="gray-color px-3" role="status">
            {{ 'auth.permissionsUnavailable' | translate }}
          </p>
        }
        <mat-accordion [displayMode]="'flat'">
          @for (group of navSections(); track group.section) {
            @if (group.section) {
              <h2 class="sub-title">{{ group.section | translate }}</h2>
            }
            @for (node of group.nodes; track node.key) {
              @if (node.children.length) {
                <mat-expansion-panel
                  [expanded]="isOpen(node)"
                  (opened)="setOpen(node, true)"
                  (closed)="setOpen(node, false)"
                >
                  <mat-expansion-panel-header
                    [class.is-active-trail]="activePath().has(node.key)"
                    [attr.title]="node.item.label | translate"
                    [attr.aria-label]="node.item.label | translate"
                    [matTooltip]="node.item.label | translate"
                    [matTooltipDisabled]="!collapse.collapsed() || collapse.drawerOpen()"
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
                  [class.active]="activePath().has(node.key)"
                  [attr.aria-current]="activePath().has(node.key) ? 'page' : null"
                  [attr.aria-label]="node.item.label | translate"
                  [matTooltip]="node.item.label | translate"
                  [matTooltipDisabled]="!collapse.collapsed() || collapse.drawerOpen()"
                  matTooltipPosition="after"
                >
                  <i [class]="node.item.icon" aria-hidden="true"></i>
                  <span class="title">{{ node.item.label | translate }}</span>
                </a>
              }
            }
          }
        </mat-accordion>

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
                        [class.is-active-trail]="activePath().has(child.key)"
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
                    [class.active]="activePath().has(child.key)"
                    [attr.aria-current]="activePath().has(child.key) ? 'page' : null"
                  >
                    <span class="title">{{ child.item.label | translate }}</span>
                  </a>
                }
              </li>
            }
          </ul>
        </ng-template>
      </nav>
    </div>
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsUnavailable = computed(
    () => !this.permissions.isAuthoritative(this.session.tenantAdmin()?.role),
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

  /** Permission-filtered tree with stable keys for repeated labels. */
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

  /** Use the most specific permitted route for the current link and all of its ancestors. */
  readonly activePath = computed<ReadonlySet<string>>(() => {
    const path = this.url().split(/[?#]/, 1)[0] ?? '';
    let longest = 0;
    let active: string[] = [];

    const walk = (nodes: readonly NavNode[], parents: readonly string[]): void => {
      for (const node of nodes) {
        if (node.children.length) {
          walk(node.children, [...parents, node.key]);
          continue;
        }
        const route = node.item.route;
        if (route && route.length > longest && (path === route || path.startsWith(route + '/'))) {
          longest = route.length;
          active = [...parents, node.key];
        }
      }
    };

    walk(this.visibleNodes(), []);
    return new Set(active);
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.collapse.drawerOpen()) {
        this.drawerToggle()?.nativeElement.focus({ preventScroll: true });
      }
    });

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        // A new page owns the open chain again: drop the manual overrides.
        this.manualSignal.set(new Map());
        this.url.set(event.urlAfterRedirects);
        if (this.collapse.drawerOpen()) {
          // The route focus service runs while the main content is still inert.
          this.collapse.close();
          this.focusAfterRender(MAIN_CONTENT_ID);
        }
      }
    });
  }

  closeDrawer(event?: Event): void {
    if (!this.collapse.drawerOpen()) return;

    event?.preventDefault();
    this.closeSidebar();
  }

  closeSidebar(): void {
    this.collapse.close();
    this.focusAfterRender('header-sidebar-toggle');
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  isOpen(node: NavNode): boolean {
    return this.manualSignal().get(node.key) ?? this.activePath().has(node.key);
  }

  setOpen(node: NavNode, open: boolean): void {
    this.manualSignal.update((current) => new Map(current).set(node.key, open));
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
      return [{ key, item, children }];
    }

    const role = this.session.tenantAdmin()?.role ?? null;
    if (!this.permissions.hasAny(role, item.permission)) {
      return [];
    }

    return [{ key, item, children: [] }];
  }
}
